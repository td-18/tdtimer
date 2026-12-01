// 本地 static server 的 brotli 流式后备，供缺少 BrotliStream 的 Windows PowerShell 使用。

import { createBrotliCompress } from "node:zlib";

process.stdin.pipe(createBrotliCompress()).pipe(process.stdout);
