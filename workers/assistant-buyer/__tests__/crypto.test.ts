import { describe, expect, it } from 'vitest';
import {
	cardLast4,
	decrypt,
	detectCardBrand,
	encrypt,
	generateMasterKey,
} from '~/utils/crypto';

const KEY = generateMasterKey();

describe('crypto', () => {
	describe('encrypt / decrypt', () => {
		it('round-trips a string', async () => {
			const envelope = await encrypt('hello world', KEY);
			const plain = await decrypt(envelope, KEY);
			expect(plain).toBe('hello world');
		});

		it('round-trips JSON blobs', async () => {
			const payload = JSON.stringify({
				cardNumber: '4242424242424242',
				cvv: '123',
			});
			const envelope = await encrypt(payload, KEY);
			const plain = await decrypt(envelope, KEY);
			expect(JSON.parse(plain)).toEqual({
				cardNumber: '4242424242424242',
				cvv: '123',
			});
		});

		it('produces a fresh IV every call', async () => {
			const a = await encrypt('same plaintext', KEY);
			const b = await encrypt('same plaintext', KEY);
			expect(a.iv).not.toBe(b.iv);
			expect(a.ciphertext).not.toBe(b.ciphertext);
		});

		it('rejects tampered ciphertext', async () => {
			const envelope = await encrypt('hello world', KEY);
			// Flip one byte in the ciphertext.
			const raw = atob(envelope.ciphertext);
			const mutated = `${String.fromCharCode(raw.charCodeAt(0) ^ 0xff)}${raw.slice(1)}`;
			const tampered = { ...envelope, ciphertext: btoa(mutated) };

			await expect(decrypt(tampered, KEY)).rejects.toThrow();
		});

		it('rejects decrypt with the wrong key', async () => {
			const envelope = await encrypt('hello world', KEY);
			const otherKey = generateMasterKey();
			await expect(decrypt(envelope, otherKey)).rejects.toThrow();
		});

		it('rejects a key with the wrong length', async () => {
			await expect(encrypt('x', btoa('short'))).rejects.toThrow(/32 bytes/);
		});
	});

	describe('card helpers', () => {
		it('extracts last 4 digits regardless of formatting', () => {
			expect(cardLast4('4242 4242 4242 4242')).toBe('4242');
			expect(cardLast4('4242-4242-4242-9999')).toBe('9999');
		});

		it('detects common card brands', () => {
			expect(detectCardBrand('4242424242424242')).toBe('visa');
			expect(detectCardBrand('5555555555554444')).toBe('mastercard');
			expect(detectCardBrand('378282246310005')).toBe('amex');
			expect(detectCardBrand('6011111111111117')).toBe('discover');
			expect(detectCardBrand('0000000000000000')).toBe('unknown');
		});
	});
});
