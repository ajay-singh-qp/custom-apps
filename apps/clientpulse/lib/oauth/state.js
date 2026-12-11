import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';
import {
  STATE_CIPHER_ALGORITHM,
  STATE_ENCRYPTION_KEY_BYTES,
  STATE_IV_LENGTH_BYTES,
} from './constants.js';

export function encryptState(payload, key) {
  const keyBuffer = Buffer.from(key, 'utf-8');
  if (keyBuffer.length !== STATE_ENCRYPTION_KEY_BYTES) {
    throw new Error(`Encryption key must be exactly ${STATE_ENCRYPTION_KEY_BYTES} bytes`);
  }
  const iv = randomBytes(STATE_IV_LENGTH_BYTES);
  const cipher = createCipheriv(STATE_CIPHER_ALGORITHM, keyBuffer, iv);
  const json = JSON.stringify(payload);
  const encrypted = Buffer.concat([cipher.update(json, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptState(encryptedState, key) {
  const parts = encryptedState.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid state format');
  }
  const [ivHex, tagHex, dataHex] = parts;
  const keyBuffer = Buffer.from(key, 'utf-8');
  const iv = Buffer.from(ivHex, 'hex');
  const tag = Buffer.from(tagHex, 'hex');
  const encryptedData = Buffer.from(dataHex, 'hex');

  const decipher = createDecipheriv(STATE_CIPHER_ALGORITHM, keyBuffer, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(encryptedData), decipher.final()]);
  return JSON.parse(decrypted.toString('utf8'));
}
