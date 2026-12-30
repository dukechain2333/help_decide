// 用系统的加密随机数取 [0, n) 的整数。
// 2^32 不一定能被 n 整除，直接取余会让前几个数略占便宜，所以丢掉尾部不完整的一段。
export function randomIndex(n) {
  const limit = 2 ** 32 - (2 ** 32 % n);
  const box = new Uint32Array(1);
  do crypto.getRandomValues(box);
  while (box[0] >= limit);
  return box[0] % n;
}
