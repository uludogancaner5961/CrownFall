// Parola hash'i: Node'un yerleşik scrypt'i (bcrypt eşdeğeri, ek bağımlılık gerektirmez). Biçim: scrypt$N$salt$hash
const crypto = require('crypto');
const N = 16384, KEYLEN = 64;
const hashPassword = pw => { const salt = crypto.randomBytes(16).toString('hex'); const h = crypto.scryptSync(String(pw), salt, KEYLEN, { N }).toString('hex'); return 'scrypt$' + N + '$' + salt + '$' + h; };
function verifyPassword(pw, stored) {
  try { const [alg, n, salt, h] = String(stored).split('$'); if (alg !== 'scrypt') return false; const calc = crypto.scryptSync(String(pw), salt, KEYLEN, { N: +n }); const exp = Buffer.from(h, 'hex'); return exp.length === calc.length && crypto.timingSafeEqual(calc, exp); } catch (e) { return false; }
}
const DUMMY = hashPassword('dummy-timing-equalizer'); // kullanıcı yoksa da aynı süreyi harcamak için
module.exports = { hashPassword, verifyPassword, DUMMY };
