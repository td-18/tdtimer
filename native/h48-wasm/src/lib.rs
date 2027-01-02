#![no_std]
#![allow(static_mut_refs)]

use core::arch::wasm32::*;
use core::panic::PanicInfo;
use core::sync::atomic::{AtomicI32, Ordering};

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
const MAX_WORKERS: usize = 32;
const CORNER_RAW_COUNT: usize = 70 * 2187; // 153,090
const EDGE_STRIDE: u32 = 70 * 512; // 35,840

#[repr(C, align(64))]
struct WorkerSlot {
    start_c: [u8; 16],
    start_e: [u8; 16],
    path: [u8; 32],
    result_moves: [u8; 32],
    last_nodes: u32,
    _pad: [u8; 28],
}

impl WorkerSlot {
    const fn new() -> Self {
        Self {
            start_c: [0; 16],
            start_e: [0; 16],
            path: [0; 32],
            result_moves: [0; 32],
            last_nodes: 0,
            _pad: [0; 28],
        }
    }
}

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

static mut WORKER_SLOTS: [WorkerSlot; MAX_WORKERS] = [const { WorkerSlot::new() }; MAX_WORKERS];
static STOP_FLAG: AtomicI32 = AtomicI32::new(0);

static mut TABLE_PTR: *const u32 = core::ptr::null();
static mut TABLE_WORDS: usize = 0;
static mut ORIENTATION_BITS: u32 = 0;
static mut MAX_BOUND: i32 = 10;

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
pub extern "C" fn ptr_stop_flag() -> *const AtomicI32 {
    &STOP_FLAG as *const AtomicI32
}

#[no_mangle]
pub extern "C" fn set_stop_flag(value: i32) {
    STOP_FLAG.store(value, Ordering::Relaxed);
}

#[no_mangle]
pub extern "C" fn ptr_start_c() -> *mut u8 {
    unsafe { WORKER_SLOTS[0].start_c.as_mut_ptr() }
}

#[no_mangle]
pub extern "C" fn ptr_start_e() -> *mut u8 {
    unsafe { WORKER_SLOTS[0].start_e.as_mut_ptr() }
}

#[no_mangle]
pub extern "C" fn ptr_result_moves() -> *const u8 {
    unsafe { WORKER_SLOTS[0].result_moves.as_ptr() }
}

#[no_mangle]
pub extern "C" fn last_nodes() -> u32 {
    unsafe { WORKER_SLOTS[0].last_nodes }
}

#[no_mangle]
pub extern "C" fn ptr_worker_result_moves(worker_id: u32) -> *const u8 {
    let idx = (worker_id as usize).min(MAX_WORKERS - 1);
    unsafe { WORKER_SLOTS[idx].result_moves.as_ptr() }
}

#[no_mangle]
pub extern "C" fn worker_last_nodes(worker_id: u32) -> u32 {
    let idx = (worker_id as usize).min(MAX_WORKERS - 1);
    unsafe { WORKER_SLOTS[idx].last_nodes }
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

#[no_mangle]
pub extern "C" fn set_table_region(ptr: u32, bytes: u32) {
    unsafe {
        TABLE_PTR = ptr as *const u32;
        TABLE_WORDS = (bytes as usize) >> 2;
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
    slot: *mut WorkerSlot,
    nodes: u32,
    node_limit: u32,
    use_inverse: bool,
    check_js_stop: bool,
    check_atomic_stop: bool,
    stop_code: i32, // 0 = ok, -2 = node-limit, -3 = time/cancel/other-found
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
    if (ctx.nodes & 16_383) == 0 {
        if ctx.check_atomic_stop && STOP_FLAG.load(Ordering::Relaxed) != 0 {
            ctx.stop_code = -3;
            return false;
        }
        if ctx.check_js_stop && should_stop() != 0 {
            ctx.stop_code = -3;
            return false;
        }
    }
    ctx.nodes += 1;

    if remaining == 0 {
        if is_solved_simd(c, e) {
            let slot = &mut *ctx.slot;
            let mut i = 0;
            while i < depth {
                slot.result_moves[i] = slot.path[i];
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
            let slot = &mut *ctx.slot;
            let mut i = 0;
            while i < depth {
                slot.result_moves[i] = slot.path[i];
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
    let slot = &mut *ctx.slot;
    let mut mv = 0;
    while mv < MOVE_COUNT {
        if *SKIP_MOVE.get_unchecked(skip_row + mv) == 0 {
            *slot.path.get_unchecked_mut(depth) = mv as u8;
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

/// 供测试与根节点使用：查询 WORKER_SLOTS[0] 起始状态的单向或双向 H48 下界。
#[no_mangle]
pub extern "C" fn query_start(use_inverse: i32) -> i32 {
    unsafe {
        if TABLE_PTR.is_null() || TABLE_WORDS == 0 {
            return -1;
        }
        let c = v128_load(WORKER_SLOTS[0].start_c.as_ptr() as *const v128);
        let e = v128_load(WORKER_SLOTS[0].start_e.as_ptr() as *const v128);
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

/// 单线程搜索单个迭代深度 bound：
/// 返回 >= 0 表示找到解（步数），-1 表示该层无解，-2 节点上限，-3 超时/取消。
#[no_mangle]
pub extern "C" fn search_depth(
    bound: i32,
    node_limit: u32,
    use_inverse: i32,
    check_stop: i32,
) -> i32 {
    unsafe {
        WORKER_SLOTS[0].last_nodes = 0;
        if TABLE_PTR.is_null() || TABLE_WORDS == 0 || bound < 0 || (bound as usize) > MAX_DEPTH {
            return -1;
        }
        let c = v128_load(WORKER_SLOTS[0].start_c.as_ptr() as *const v128);
        let e = v128_load(WORKER_SLOTS[0].start_e.as_ptr() as *const v128);
        let mut ctx = SearchCtx {
            slot: &mut WORKER_SLOTS[0] as *mut WorkerSlot,
            nodes: 0,
            node_limit,
            use_inverse: use_inverse != 0,
            check_js_stop: check_stop != 0,
            check_atomic_stop: false,
            stop_code: 0,
            found_len: -1,
        };
        let found = dfs(&mut ctx, c, e, 0, bound, 0);
        WORKER_SLOTS[0].last_nodes = ctx.nodes;
        if found {
            ctx.found_len
        } else if ctx.stop_code != 0 {
            ctx.stop_code
        } else {
            -1
        }
    }
}

/// 多线程并行子任务入口：从 WORKER_SLOTS[0] 的起始状态出发，先执行 (m0, m1) 两步前缀，
/// 再在 WORKER_SLOTS[worker_id] 私有槽位上搜索剩余 bound - 2 层。
/// 全程通过 STOP_FLAG 原子标志检查中止，零 JS 回调开销。
#[no_mangle]
pub extern "C" fn search_prefix2(
    worker_id: u32,
    bound: i32,
    m0: u32,
    m1: u32,
    node_limit: u32,
    use_inverse: i32,
) -> i32 {
    unsafe {
        let idx = (worker_id as usize).min(MAX_WORKERS - 1);
        let slot = &mut WORKER_SLOTS[idx];
        slot.last_nodes = 0;
        if TABLE_PTR.is_null()
            || TABLE_WORDS == 0
            || bound < 2
            || (bound as usize) > MAX_DEPTH
            || (m0 as usize) >= MOVE_COUNT
            || (m1 as usize) >= MOVE_COUNT
        {
            return -1;
        }
        if STOP_FLAG.load(Ordering::Relaxed) != 0 {
            return -3;
        }

        let c0 = v128_load(WORKER_SLOTS[0].start_c.as_ptr() as *const v128);
        let e0 = v128_load(WORKER_SLOTS[0].start_e.as_ptr() as *const v128);
        let (c1, e1) = apply_move_simd(c0, e0, m0 as usize);
        let (c2, e2) = apply_move_simd(c1, e1, m1 as usize);

        slot.path[0] = m0 as u8;
        slot.path[1] = m1 as u8;

        let mut ctx = SearchCtx {
            slot: slot as *mut WorkerSlot,
            nodes: 0,
            node_limit,
            use_inverse: use_inverse != 0,
            check_js_stop: false,
            check_atomic_stop: true,
            stop_code: 0,
            found_len: -1,
        };
        let found = dfs(&mut ctx, c2, e2, 2, bound - 2, (m1 as usize) + 1);
        slot.last_nodes = ctx.nodes;
        if found {
            STOP_FLAG.store(1, Ordering::Relaxed);
            ctx.found_len
        } else if ctx.stop_code != 0 {
            ctx.stop_code
        } else {
            -1
        }
    }
}
