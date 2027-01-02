#![no_std]
#![allow(static_mut_refs)]

use core::arch::wasm32::*;
use core::panic::PanicInfo;

#[panic_handler]
fn panic(_info: &PanicInfo) -> ! {
    unreachable()
}

#[link(wasm_import_module = "env")]
extern "C" {
    fn should_stop() -> i32;
}

const MOVE_COUNT: usize = 18;
const MAX_DEPTH: usize = 24;
const CORNER_RAW_COUNT: usize = 70 * 2187; // 153,090
const EDGE_STRIDE: u32 = 70 * 512; // 35,840

static mut CORNER_CLASS: [u32; CORNER_RAW_COUNT] = [0; CORNER_RAW_COUNT];
static mut SYM_EDGES: [[u8; 16]; 48] = [[0xff; 16]; 48];
static mut SYM_SRC: [[u8; 16]; 48] = [[0xff; 16]; 48];
static mut SYM_INV: [u8; 48] = [0; 48];
static mut SEP8: [u8; 128] = [0; 128];
static mut SEP12: [u16; 2048] = [0; 2048];

static mut MOVE_C_PERM: [[u8; 16]; MOVE_COUNT] = [[0xff; 16]; MOVE_COUNT];
static mut MOVE_C_TWIST: [[u8; 16]; MOVE_COUNT] = [[0; 16]; MOVE_COUNT];
static mut MOVE_E_PERM: [[u8; 16]; MOVE_COUNT] = [[0xff; 16]; MOVE_COUNT];
static mut MOVE_E_FLIP: [[u8; 16]; MOVE_COUNT] = [[0; 16]; MOVE_COUNT];

static mut SKIP_MOVE: [u8; (MOVE_COUNT + 1) * MOVE_COUNT] = [0; (MOVE_COUNT + 1) * MOVE_COUNT];

static mut START_C: [u8; 16] = [0; 16];
static mut START_E: [u8; 16] = [0; 16];
static mut RESULT_MOVES: [u8; 32] = [0; 32];

static mut TABLE_PTR: *const u32 = core::ptr::null();
static mut TABLE_WORDS: usize = 0;
static mut ORIENTATION_BITS: u32 = 0;
static mut MAX_BOUND: i32 = 10;
static mut LAST_NODES: u32 = 0;

static mut PATH: [u8; MAX_DEPTH + 1] = [0; MAX_DEPTH + 1];

#[no_mangle]
pub extern "C" fn ptr_corner_class() -> *mut u32 {
    unsafe { CORNER_CLASS.as_mut_ptr() }
}

#[no_mangle]
pub extern "C" fn ptr_sym_edges() -> *mut u8 {
    unsafe { SYM_EDGES.as_mut_ptr() as *mut u8 }
}

#[no_mangle]
pub extern "C" fn ptr_sym_inv() -> *mut u8 {
    unsafe { SYM_INV.as_mut_ptr() }
}

#[no_mangle]
pub extern "C" fn ptr_sep8() -> *mut u8 {
    unsafe { SEP8.as_mut_ptr() }
}

#[no_mangle]
pub extern "C" fn ptr_sep12() -> *mut u16 {
    unsafe { SEP12.as_mut_ptr() }
}

#[no_mangle]
pub extern "C" fn ptr_move_c_perm() -> *mut u8 {
    unsafe { MOVE_C_PERM.as_mut_ptr() as *mut u8 }
}

#[no_mangle]
pub extern "C" fn ptr_move_c_twist() -> *mut u8 {
    unsafe { MOVE_C_TWIST.as_mut_ptr() as *mut u8 }
}

#[no_mangle]
pub extern "C" fn ptr_move_e_perm() -> *mut u8 {
    unsafe { MOVE_E_PERM.as_mut_ptr() as *mut u8 }
}

#[no_mangle]
pub extern "C" fn ptr_move_e_flip() -> *mut u8 {
    unsafe { MOVE_E_FLIP.as_mut_ptr() as *mut u8 }
}

#[no_mangle]
pub extern "C" fn ptr_start_c() -> *mut u8 {
    unsafe { START_C.as_mut_ptr() }
}

#[no_mangle]
pub extern "C" fn ptr_start_e() -> *mut u8 {
    unsafe { START_E.as_mut_ptr() }
}

#[no_mangle]
pub extern "C" fn ptr_result_moves() -> *const u8 {
    unsafe { RESULT_MOVES.as_ptr() }
}

#[no_mangle]
pub extern "C" fn last_nodes() -> u32 {
    unsafe { LAST_NODES }
}

#[no_mangle]
pub extern "C" fn init_meta(orientation_bits: u32, max_bound: i32) {
    unsafe {
        ORIENTATION_BITS = orientation_bits;
        MAX_BOUND = max_bound;

        for s in 0..48 {
            for p in 0..12 {
                SYM_SRC[s][p] = SYM_EDGES[s][p] >> 1;
            }
            for p in 12..16 {
                SYM_SRC[s][p] = 0xff;
                SYM_EDGES[s][p] = 0;
            }
        }

        for mv in 0..MOVE_COUNT {
            SKIP_MOVE[mv] = 0;
            let face = mv / 3;
            for last in 0..MOVE_COUNT {
                let last_face = last / 3;
                SKIP_MOVE[(last + 1) * MOVE_COUNT + mv] =
                    if last_face == face || last_face == face + 3 {
                        1
                    } else {
                        0
                    };
            }
        }
    }
}

#[no_mangle]
pub extern "C" fn alloc_table(bytes: u32) -> u32 {
    unsafe {
        let needed_pages = ((bytes as usize) + 65_535) >> 16;
        let prev_pages = memory_grow(0, needed_pages);
        if prev_pages == usize::MAX {
            return 0;
        }
        let ptr = prev_pages << 16;
        TABLE_PTR = ptr as *const u32;
        TABLE_WORDS = (bytes as usize) >> 2;
        ptr as u32
    }
}

#[inline(always)]
unsafe fn is_solved_simd(c: v128, e: v128) -> bool {
    let solved_c = u8x16(0, 1, 2, 3, 4, 5, 6, 7, 0, 0, 0, 0, 0, 0, 0, 0);
    let solved_e = u8x16(0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 0, 0, 0, 0);
    let diff = v128_or(v128_xor(c, solved_c), v128_xor(e, solved_e));
    !v128_any_true(diff)
}

#[inline(always)]
unsafe fn apply_move_simd(c: v128, e: v128, mv: usize) -> (v128, v128) {
    let cp = v128_load(MOVE_C_PERM.as_ptr().add(mv) as *const v128);
    let ct = v128_load(MOVE_C_TWIST.as_ptr().add(mv) as *const v128);
    let ep = v128_load(MOVE_E_PERM.as_ptr().add(mv) as *const v128);
    let ef = v128_load(MOVE_E_FLIP.as_ptr().add(mv) as *const v128);

    let permuted_c = i8x16_swizzle(c, cp);
    let sum = i8x16_add(permuted_c, ct);
    let splat24 = u8x16_splat(24);
    let wrap = v128_and(u8x16_ge(sum, splat24), splat24);
    let next_c = i8x16_sub(sum, wrap);

    let next_e = v128_xor(i8x16_swizzle(e, ep), ef);
    (next_c, next_e)
}

#[inline(always)]
unsafe fn invert_simd(c: v128, e: v128) -> (v128, v128) {
    const INV_CO: [u8; 4] = [0, 16, 8, 0];
    let ca: [u8; 16] = core::mem::transmute(c);
    let ea: [u8; 16] = core::mem::transmute(e);
    let mut ic = [0u8; 16];
    let mut ie = [0u8; 16];

    let mut i = 0;
    while i < 8 {
        let v = *ca.get_unchecked(i);
        *ic.get_unchecked_mut((v & 7) as usize) =
            *INV_CO.get_unchecked((v >> 3) as usize) | (i as u8);
        i += 1;
    }
    let mut j = 0;
    while j < 12 {
        let v = *ea.get_unchecked(j);
        *ie.get_unchecked_mut((v >> 1) as usize) = ((j as u8) << 1) | (v & 1);
        j += 1;
    }
    (
        core::mem::transmute::<[u8; 16], v128>(ic),
        core::mem::transmute::<[u8; 16], v128>(ie),
    )
}

#[inline(always)]
unsafe fn h48_lookup(c: v128, e: v128) -> i32 {
    let ca: [u8; 16] = core::mem::transmute(c);
    let co: usize = ((ca[0] >> 3) as usize)
        + ((ca[1] >> 3) as usize) * 3
        + ((ca[2] >> 3) as usize) * 9
        + ((ca[3] >> 3) as usize) * 27
        + ((ca[4] >> 3) as usize) * 81
        + ((ca[5] >> 3) as usize) * 243
        + ((ca[6] >> 3) as usize) * 729;

    let mask = (i8x16_bitmask(i8x16_shl(c, 5)) as usize) & 127;
    let entry = *CORNER_CLASS.get_unchecked(co * 70 + (*SEP8.get_unchecked(mask) as usize));
    let sym_idx = (entry & 63) as usize;
    let inv_idx = *SYM_INV.get_unchecked(sym_idx) as usize;

    let sym_src = v128_load(SYM_SRC.as_ptr().add(sym_idx) as *const v128);
    let sym_edg = v128_load(SYM_EDGES.as_ptr().add(sym_idx) as *const v128);
    let inv_edg = v128_load(SYM_EDGES.as_ptr().add(inv_idx) as *const v128);

    let gathered = i8x16_swizzle(e, sym_src);
    let piece_ids = u8x16_shr(gathered, 1);
    let inv_bytes = i8x16_swizzle(inv_edg, piece_ids);

    let outer_full = (i8x16_bitmask(i8x16_shl(inv_bytes, 3)) as u32) & 0xfff;
    let inner_raw = (i8x16_bitmask(i8x16_shl(inv_bytes, 4)) as u32) & 0xfff;

    let mut rem = (!outer_full) & 0xfff;
    let mut inner: u32 = 0;
    let mut inner_pos: u32 = 0;
    while rem != 0 {
        let bit = rem.trailing_zeros();
        inner |= ((inner_raw >> bit) & 1) << inner_pos;
        inner_pos += 1;
        rem &= rem - 1;
    }

    let orbit: u32 = (entry >> 6) * EDGE_STRIDE
        + (*SEP8.get_unchecked((inner & 127) as usize) as u32) * 512
        + (*SEP12.get_unchecked((outer_full & 2047) as usize) as u32);

    let bits = ORIENTATION_BITS;
    let index: u32 = if bits == 0 {
        orbit
    } else {
        let eo_vec = i8x16_shl(v128_xor(v128_xor(gathered, sym_edg), inv_bytes), 7);
        let eo11 = (i8x16_bitmask(eo_vec) as u32) & 2047;
        ((orbit & !511) << bits) | ((eo11 >> (11 - bits)) << 9) | (orbit & 511)
    };

    let word_idx = (index >> 4) as usize;
    let shift = (index & 15) << 1;
    let code = ((*TABLE_PTR.add(word_idx)) >> shift) & 3;
    if code == 0 {
        ((*TABLE_PTR.add(word_idx & !3)) & 15) as i32
    } else {
        (code as i32) + MAX_BOUND - 3
    }
}

struct SearchCtx {
    nodes: u32,
    node_limit: u32,
    use_inverse: bool,
    check_stop: bool,
    stop_code: i32, // 0 = ok, -2 = node-limit, -3 = time/cancel
    found_len: i32,
}

unsafe fn dfs(
    ctx: &mut SearchCtx,
    c: v128,
    e: v128,
    depth: usize,
    remaining: i32,
    last_move: usize,
) -> bool {
    if ctx.nodes >= ctx.node_limit {
        ctx.stop_code = -2;
        return false;
    }
    if ctx.check_stop && (ctx.nodes & 16_383) == 0 && should_stop() != 0 {
        ctx.stop_code = -3;
        return false;
    }
    ctx.nodes += 1;

    if remaining == 0 {
        if is_solved_simd(c, e) {
            let mut i = 0;
            while i < depth {
                RESULT_MOVES[i] = PATH[i];
                i += 1;
            }
            ctx.found_len = depth as i32;
            return true;
        }
        return false;
    }

    if remaining < MAX_BOUND {
        let h = h48_lookup(c, e);
        if h > remaining {
            return false;
        }
        if h == 0 && is_solved_simd(c, e) {
            let mut i = 0;
            while i < depth {
                RESULT_MOVES[i] = PATH[i];
                i += 1;
            }
            ctx.found_len = depth as i32;
            return true;
        }
        if ctx.use_inverse {
            let (ic, ie) = invert_simd(c, e);
            let h_inv = h48_lookup(ic, ie);
            if h_inv > remaining {
                return false;
            }
        }
    }

    let skip_row = last_move * MOVE_COUNT;
    let next_depth = depth + 1;
    let next_remaining = remaining - 1;
    let mut mv = 0;
    while mv < MOVE_COUNT {
        if *SKIP_MOVE.get_unchecked(skip_row + mv) == 0 {
            *PATH.get_unchecked_mut(depth) = mv as u8;
            let (nc, ne) = apply_move_simd(c, e, mv);
            if dfs(ctx, nc, ne, next_depth, next_remaining, mv + 1) {
                return true;
            }
            if ctx.stop_code != 0 {
                return false;
            }
        }
        mv += 1;
    }
    false
}

/// 供测试与根节点使用：查询 START_C / START_E 的单向或双向 H48 下界。
#[no_mangle]
pub extern "C" fn query_start(use_inverse: i32) -> i32 {
    unsafe {
        if TABLE_PTR.is_null() || TABLE_WORDS == 0 {
            return -1;
        }
        let c = v128_load(START_C.as_ptr() as *const v128);
        let e = v128_load(START_E.as_ptr() as *const v128);
        let h = h48_lookup(c, e);
        if use_inverse != 0 && h < MAX_BOUND {
            let (ic, ie) = invert_simd(c, e);
            let h_inv = h48_lookup(ic, ie);
            if h_inv > h {
                return h_inv;
            }
        }
        h
    }
}

/// 搜索单个迭代深度 bound：
/// 返回 >= 0 表示找到解（步数），-1 表示该层无解，-2 节点上限，-3 超时/取消。
#[no_mangle]
pub extern "C" fn search_depth(
    bound: i32,
    node_limit: u32,
    use_inverse: i32,
    check_stop: i32,
) -> i32 {
    unsafe {
        LAST_NODES = 0;
        if TABLE_PTR.is_null() || TABLE_WORDS == 0 || bound < 0 || (bound as usize) > MAX_DEPTH {
            return -1;
        }
        let c = v128_load(START_C.as_ptr() as *const v128);
        let e = v128_load(START_E.as_ptr() as *const v128);
        let mut ctx = SearchCtx {
            nodes: 0,
            node_limit,
            use_inverse: use_inverse != 0,
            check_stop: check_stop != 0,
            stop_code: 0,
            found_len: -1,
        };
        let found = dfs(&mut ctx, c, e, 0, bound, 0);
        LAST_NODES = ctx.nodes;
        if found {
            ctx.found_len
        } else if ctx.stop_code != 0 {
            ctx.stop_code
        } else {
            -1
        }
    }
}
