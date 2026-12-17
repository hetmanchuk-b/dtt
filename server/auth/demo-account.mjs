import { scrypt as scryptCallback, timingSafeEqual } from 'node:crypto'
import { demoUser } from './tokens.mjs'

// Public demo account, not a server secret. Never store/compare plaintext passwords.
const salt = 'inventory-demo-account-v1'
const digest = Buffer.from(
  'fce8214c6c4770b2853c9ed29be836586e96b421a8e765965b8bd76bb64bf9d89ba107aff6e3c6893224d8b7198e4bfd3be40ce9fec7e0ba8132e73c83b109b4',
  'hex',
)

/** @param {string} username
 * @param {string} password
 */
export async function verifyDemoCredentials(username, password) {
  // A bounded scrypt operation is performed even for an unknown username.
  const candidate = await new Promise((resolve, reject) => {
    scryptCallback(
      password,
      salt,
      64,
      { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (error, key) => {
        if (error) reject(error)
        else resolve(key)
      },
    )
  })
  return timingSafeEqual(candidate, digest) && username === demoUser.username
}
