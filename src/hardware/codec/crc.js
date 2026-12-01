// 校验和
//
// 目前只有 GAN 计时器用的 CRC-16/CCITT-FALSE；抽成独立模块，后续品牌
// 需要别的 CRC / 校验方式时按同样方式在这里扩展，不往协议驱动里塞。

// CRC-16/CCITT-FALSE：初值 0xFFFF，多项式 0x1021
export function crc16ccitt(bytes, start = 0, end = bytes.length) {
    let crc = 0xffff;
    for (let i = start; i < end; i++) {
        crc ^= (bytes[i] & 0xff) << 8;
        for (let bit = 0; bit < 8; bit++) {
            crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) : (crc << 1);
            crc &= 0xffff;
        }
    }
    return crc;
}
