// SPDX-License-Identifier: GPL-3.0-only
//
// FTO 求解器所需的最小 mathlib 子集，来源 csTimer lib/mathlib.js（GPLv3）。
// 只保留坐标、置换、剪枝表与 IDA* Searcher；算法未改动。

const $ = { isArray: Array.isArray };
const DEBUG = false;

const Cnk = [];
const fact = [1];
for (let i = 0; i < 32; ++i) {
    Cnk[i] = [];
    for (let j = 0; j < 32; ++j) Cnk[i][j] = 0;
}
for (let i = 0; i < 32; ++i) {
    Cnk[i][0] = Cnk[i][i] = 1;
    fact[i + 1] = fact[i] * (i + 1);
    for (let j = 1; j < i; ++j) Cnk[i][j] = Cnk[i - 1][j - 1] + Cnk[i - 1][j];
}

function getPruning(table, index) {
    return (table[index >> 3] >> ((index & 7) << 2)) & 15;
}

function setNPerm(arr, idx, n, even) {
    let prt = 0;
    if (even < 0) idx <<= 1;
    if (n >= 16) {
        arr[n - 1] = 0;
        for (let i = n - 2; i >= 0; i--) {
            arr[i] = idx % (n - i);
            prt ^= arr[i];
            idx = ~~(idx / (n - i));
            // eslint-disable-next-line for-direction
            for (let j = i + 1; j < n; j--) {
                arr[j] >= arr[i] && arr[j]++;
            }
        }
        if (even < 0 && (prt & 1) !== 0) {
            const tmp = arr[n - 1];
            arr[n - 1] = arr[n - 2];
            arr[n - 2] = tmp;
        }
        return arr;
    }
    let vall = 0x76543210;
    let valh = 0xfedcba98;
    for (let i = 0; i < n - 1; i++) {
        const p = fact[n - 1 - i];
        let v = idx / p;
        idx = idx % p;
        prt ^= v;
        v <<= 2;
        if (v >= 32) {
            v = v - 32;
            arr[i] = (valh >> v) & 0xf;
            const m = (1 << v) - 1;
            valh = (valh & m) + ((valh >> 4) & ~m);
        } else {
            arr[i] = (vall >> v) & 0xf;
            const m = (1 << v) - 1;
            vall = (vall & m) + ((vall >>> 4) & ~m) + (valh << 28);
            valh = valh >> 4;
        }
    }
    if (even < 0 && (prt & 1) !== 0) {
        arr[n - 1] = arr[n - 2];
        arr[n - 2] = vall & 0xf;
    } else {
        arr[n - 1] = vall & 0xf;
    }
    return arr;
}

function getNPerm(arr, n, even) {
    n = n || arr.length;
    let idx = 0;
    if (n >= 16) {
        for (let i = 0; i < n - 1; i++) {
            idx *= n - i;
            for (let j = i + 1; j < n; j++) {
                arr[j] < arr[i] && idx++;
            }
        }
        return even < 0 ? idx >> 1 : idx;
    }
    let vall = 0x76543210;
    let valh = 0xfedcba98;
    for (let i = 0; i < n - 1; i++) {
        const v = arr[i] << 2;
        idx *= n - i;
        if (v >= 32) {
            idx += (valh >> (v - 32)) & 0xf;
            valh -= 0x11111110 << (v - 32);
        } else {
            idx += (vall >> v) & 0xf;
            valh -= 0x11111111;
            vall -= 0x11111110 << v;
        }
    }
    return even < 0 ? idx >> 1 : idx;
}

function getNParity(idx, n) {
    let p = 0;
    for (let i = n - 2; i >= 0; --i) {
        p ^= idx % (n - i);
        idx = ~~(idx / (n - i));
    }
    return p & 1;
}

function getNOri(arr, n, evenbase) {
    const base = Math.abs(evenbase);
    let idx = evenbase < 0 ? 0 : arr[0] % base;
    for (let i = n - 1; i > 0; i--) {
        idx = idx * base + (arr[i] % base);
    }
    return idx;
}

function setNOri(arr, idx, n, evenbase) {
    const base = Math.abs(evenbase);
    let parity = base * n;
    for (let i = 1; i < n; i++) {
        arr[i] = idx % base;
        parity -= arr[i];
        idx = ~~(idx / base);
    }
    arr[0] = (evenbase < 0 ? parity : idx) % base;
    return arr;
}

function bitCount(x) {
    x -= (x >> 1) & 0x55555555;
    x = (x & 0x33333333) + ((x >> 2) & 0x33333333);
    return (((x + (x >> 4)) & 0x0f0f0f0f) * 0x01010101) >> 24;
}

function getMPerm(arr, n, cnts, cums) {
    let seen = ~0;
    let idx = 0;
    let x = 1;
    for (let i = 0; i < n; i++) {
        const pi = arr[i];
        idx = idx * (n - i) + bitCount(seen & ((1 << cums[pi]) - 1)) * x;
        x = x * cnts[pi]--;
        seen &= ~(1 << (cums[pi] + cnts[pi]));
    }
    return Math.round(idx / x);
}

function setMPerm(arr, idx, n, cnts, x) {
    for (let i = 0; i < n; i++) {
        for (let j = 0; j < cnts.length; j++) {
            if (cnts[j] === 0) continue;
            const x2 = ~~((x * cnts[j]) / (n - i));
            if (idx < x2) {
                cnts[j]--;
                arr[i] = j;
                x = x2;
                break;
            }
            idx -= x2;
        }
    }
    return arr;
}

function Coord(type, length, evenbase) {
    this.length = length;
    this.evenbase = evenbase;
    if (type === "p") {
        this.get = (arr) => getNPerm(arr, this.length, this.evenbase);
        this.set = (arr, idx) => setNPerm(arr, idx, this.length, this.evenbase);
    } else if (type === "o") {
        this.get = (arr) => getNOri(arr, this.length, this.evenbase);
        this.set = (arr, idx) => setNOri(arr, idx, this.length, this.evenbase);
    } else if (type === "c") {
        const cnts = evenbase;
        this.cnts = cnts.slice();
        this.cntn = this.cnts.length;
        this.cums = [0];
        for (let i = 1; i <= this.cntn; i++) {
            this.cums[i] = this.cums[i - 1] + cnts[i - 1];
        }
        this.n = this.cums[this.cntn];
        let n = this.n;
        let x = 1;
        for (let i = 0; i < this.cntn; i++) {
            for (let j = 1; j <= cnts[i]; j++, n--) {
                x *= n / j;
            }
        }
        this.x = Math.round(x);
        this.get = (arr) => getMPerm(arr, this.n, this.cnts.slice(), this.cums);
        this.set = (arr, idx) => setMPerm(arr, idx, this.n, this.cnts.slice(), this.x);
    }
}

function fillFacelet(facelets, f, perm, ori, divcol) {
    for (let i = 0; i < facelets.length; i++) {
        const cubie = facelets[i];
        const p = perm[i] === undefined ? i : perm[i];
        if (typeof cubie === "number") {
            f[cubie] = ~~(facelets[p] / divcol);
            continue;
        }
        const o = ori[i] || 0;
        for (let j = 0; j < cubie.length; j++) {
            f[cubie[(j + o) % cubie.length]] = ~~(facelets[p][j] / divcol);
        }
    }
}

function detectFacelet(facelets, f, perm, ori, divcol) {
    for (let i = 0; i < facelets.length; i++) {
        const n_ori = facelets[i].length;
        out: for (let j = 0; j < facelets.length + 1; j++) {
            if (j === facelets.length) return -1;
            if (facelets[j].length !== n_ori) continue;
            for (let o = 0; o < n_ori; o++) {
                let isMatch = true;
                for (let t = 0; t < n_ori; t++) {
                    if (~~(facelets[j][t] / divcol) !== f[facelets[i][(t + o) % n_ori]]) {
                        isMatch = false;
                        break;
                    }
                }
                if (isMatch) {
                    perm[i] = j;
                    ori[i] = o;
                    break out;
                }
            }
        }
    }
    return 0;
}

function createMoveHash(initState, validMoves, hashFunc, moveFunc) {
    const states = [initState];
    const hash2idx = {};
    const depthEnds = [];
    hash2idx[hashFunc(initState)] = 0;
    depthEnds[0] = 1;
    const moveTable = [];
    for (let m = 0; m < validMoves.length; m++) moveTable[m] = [];
    for (let i = 0; i < states.length; i++) {
        if (i === depthEnds.at(-1)) depthEnds.push(states.length);
        const curState = states[i];
        for (let m = 0; m < validMoves.length; m++) {
            const newState = moveFunc(curState, validMoves[m]);
            if (!newState) {
                moveTable[m][i] = -1;
                continue;
            }
            const newHash = hashFunc(newState);
            if (!(newHash in hash2idx)) {
                hash2idx[newHash] = states.length;
                states.push(newState);
            }
            moveTable[m][i] = hash2idx[newHash];
        }
    }
    if (DEBUG) console.log("[move hash]", states.length, depthEnds);
    return [moveTable, hash2idx];
}

function createPrun(prun, init, size, maxd, doMove, N_MOVES, N_POWER, N_INV) {
    const isMoveTable = $.isArray(doMove);
    N_MOVES = N_MOVES || 6;
    N_POWER = N_POWER || 3;
    N_INV = N_INV || 256;
    maxd = maxd || 256;
    for (let i = 0, len = (size + 7) >>> 3; i < len; i++) prun[i] = -1;
    if (!$.isArray(init)) init = [init];
    for (let i = 0; i < init.length; i++) {
        prun[init[i] >> 3] ^= 15 << ((init[i] & 7) << 2);
    }
    let val = 0;
    for (let l = 0; l <= maxd; l++) {
        let done = 0;
        const inv = l >= N_INV;
        const fill = (l + 1) ^ 15;
        const find = inv ? 0xf : l;
        const check = inv ? l : 0xf;
        out: for (let p = 0; p < size; p++, val >>= 4) {
            if ((p & 7) === 0) {
                val = prun[p >> 3];
                if (!inv && val === -1) {
                    p += 7;
                    continue;
                }
            }
            if ((val & 0xf) !== find) continue;
            for (let m = 0; m < N_MOVES; m++) {
                let q = p;
                for (let c = 0; c < N_POWER; c++) {
                    q = isMoveTable ? doMove[m][q] : doMove(q, m);
                    if (q < 0) break;
                    if (getPruning(prun, q) !== check) continue;
                    ++done;
                    if (inv) {
                        prun[p >> 3] ^= fill << ((p & 7) << 2);
                        continue out;
                    }
                    prun[q >> 3] ^= fill << ((q & 7) << 2);
                }
            }
        }
        if (done === 0) break;
    }
}

function Searcher(isSolved, getPrun, doMove, N_AXIS, N_POWER, ckmv) {
    this.isSolved = isSolved || (() => true);
    this.getPrun = getPrun;
    this.doMove = doMove;
    this.N_AXIS = N_AXIS;
    this.N_POWER = N_POWER;
    this.ckmv = ckmv || valuedArray(N_AXIS, (i) => 1 << i);
}

Searcher.prototype.solve = function (idx, minl, MAXL, callback, cost) {
    const sols = this.solveMulti([idx], minl, MAXL, callback, cost);
    return sols == null ? null : sols[0];
};

Searcher.prototype.solveMulti = function (idxs, minl, MAXL, callback, cost) {
    this.sidx = 0;
    this.sol = [];
    this.length = minl;
    this.idxs = idxs;
    return this.nextMulti(MAXL, callback, cost);
};

Searcher.prototype.next = function (MAXL, callback, cost) {
    const sols = this.nextMulti(MAXL, callback, cost);
    return sols == null ? null : sols[0];
};

Searcher.prototype.nextMulti = function (MAXL, callback, cost) {
    this.cost = (cost || 1e9) + 1;
    this.callback = callback || (() => true);
    for (; this.length <= MAXL; this.length++) {
        for (; this.sidx < this.idxs.length; this.sidx++) {
            if (this.idaSearch(this.idxs[this.sidx], this.length, 0, -1, this.sol) === 0) {
                return this.cost <= 0 ? null : [this.sol, this.sidx];
            }
        }
        this.sidx = 0;
    }
    return null;
};

Searcher.prototype.idaSearch = function (idx, maxl, depth, lm, sol) {
    if (--this.cost <= 0) return 0;
    const prun = this.getPrun(idx);
    if (prun > maxl) {
        return prun > maxl + 1 ? 2 : 1;
    }
    if (maxl === 0) {
        return this.isSolved(idx) && this.callback(sol, this.sidx) ? 0 : 1;
    }
    if (prun === 0 && maxl === 1 && this.isSolved(idx)) return 1;
    let axis = sol.length > depth ? sol[depth][0] : 0;
    for (; axis < this.N_AXIS; axis++) {
        if ((this.ckmv[lm] >> axis) & 1) continue;
        let idx1 = $.isArray(idx) ? idx.slice() : idx;
        let pow = sol.length > depth ? sol[depth][1] : 0;
        for (; pow < this.N_POWER; pow++) {
            idx1 = this.doMove(idx1, axis, pow);
            if (idx1 == null) break;
            sol[depth] = [axis, pow];
            const ret = this.idaSearch(idx1, maxl - 1, depth + 1, axis, sol);
            if (ret === 0) return 0;
            sol.pop();
            if (ret === 2) break;
        }
    }
    return 1;
};

function valuedArray(len, val) {
    const ret = [];
    const isFun = typeof val === "function";
    for (let i = 0; i < len; i++) ret[i] = isFun ? val(i) : val;
    return ret;
}

function permOriMult(p1, p2, prod, o1, o2, ori, oriMod) {
    for (let i = 0; i < p2.length; i++) {
        if (oriMod) ori[i] = (o1[p2[i]] + o2[i]) % oriMod;
        prod[i] = p1[p2[i]];
    }
}

export const mathlib = {
    Cnk,
    fact,
    bitCount,
    getPruning,
    setNOri,
    getNOri,
    setNPerm,
    getNPerm,
    getNParity,
    Coord,
    createMoveHash,
    createPrun,
    fillFacelet,
    detectFacelet,
    Searcher,
    permOriMult,
};
