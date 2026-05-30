import crypto from 'crypto';
import { cookies } from 'next/headers';

const JWT_SECRET = process.env.JWT_SECRET || 'super-secret-default-key-1234';

// PASSWORD HASHING USING SCRYPT
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, originalHash] = storedHash.split(':');
  if (!salt || !originalHash) return false;
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return hash === originalHash;
}

// STABLE BASE64URL ENCODING HELPERS
function base64url(source: Buffer | string): string {
  const buf = Buffer.isBuffer(source) ? source : Buffer.from(source);
  return buf.toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64urlDecode(str: string): string {
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) {
    base64 += '=';
  }
  return Buffer.from(base64, 'base64').toString('utf8');
}

// HANDMADE ULTRA-COMPATIBLE JWT SIGN / VERIFY
export function signToken(payload: object): string {
  const header = { alg: 'HS256', typ: 'JWT' };
  const encodedHeader = base64url(JSON.stringify(header));
  const encodedPayload = base64url(JSON.stringify(payload));
  
  const tokenInput = `${encodedHeader}.${encodedPayload}`;
  const signature = crypto.createHmac('sha256', JWT_SECRET)
    .update(tokenInput)
    .digest();
  const encodedSignature = base64url(signature);
  
  return `${tokenInput}.${encodedSignature}`;
}

export function verifyToken(token: string): any {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    
    const [encodedHeader, encodedPayload, encodedSignature] = parts;
    const tokenInput = `${encodedHeader}.${encodedPayload}`;
    
    const expectedSignature = crypto.createHmac('sha256', JWT_SECRET)
      .update(tokenInput)
      .digest();
    const encodedExpectedSignature = base64url(expectedSignature);
    
    if (encodedSignature !== encodedExpectedSignature) {
      return null;
    }
    
    const payload = JSON.parse(base64urlDecode(encodedPayload));
    // Check expiration if 'exp' is present
    if (payload.exp && Date.now() >= payload.exp * 1000) {
      return null;
    }
    
    return payload;
  } catch (err) {
    return null;
  }
}

// RETRIEVE CURRENT USER FROM REQUEST COOKIES
export async function getCurrentUser() {
  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get('screener_session');
    if (!sessionCookie || !sessionCookie.value) {
      return null;
    }
    return verifyToken(sessionCookie.value);
  } catch (err) {
    return null;
  }
}
