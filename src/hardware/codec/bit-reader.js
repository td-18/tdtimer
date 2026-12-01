// 位流读取
//
// 蓝牙协议大多按位定义字段，不是整字节对齐。这里把整帧展开成二进制位串，
// 按「起始位 + 位宽」取值；16 / 32 位额外支持小端，方便直接读时间戳和串号。

export class BitReader {
    constructor(bytes) {
        this.bits = Array.from(bytes, (byte) => (byte + 0x100).toString(2).slice(1)).join("");
    }

    get(startBit, bitLength, littleEndian = false) {
        if (bitLength <= 8) return parseInt(this.bits.slice(startBit, startBit + bitLength) || "0", 2);
        if (bitLength === 16 || bitLength === 32) {
            const buf = new Uint8Array(bitLength / 8);
            for (let i = 0; i < buf.length; i++) {
                buf[i] = parseInt(this.bits.slice(8 * i + startBit, 8 * i + startBit + 8), 2);
            }
            const dv = new DataView(buf.buffer);
            return bitLength === 16 ? dv.getUint16(0, littleEndian) : dv.getUint32(0, littleEndian);
        }
        throw new Error("不支持的位宽");
    }
}
