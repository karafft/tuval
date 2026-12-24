import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthError, currentUser, login, logout, register } from './auth';

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

const rejection = (promise: Promise<unknown>) =>
  promise.then(() => { throw new Error('hata bekleniyordu'); }, (error: Error) => error);
const stored = () => Object.keys(localStorage).map((key) => `${key}=${localStorage.getItem(key)}`).join('\n');

describe('oturum', () => {
  it('kayıtlı kullanıcı aynı kimlikle giriş yapar', async () => {
    const created = await register('Zeynep', 'parola1');
    logout();

    const user = await login('Zeynep', 'parola1');

    expect(user).toEqual({ id: created.id, username: 'Zeynep' });
    expect(currentUser()).toEqual(user);
  });

  it('çıkıştan sonra geçerli kullanıcı yoktur', async () => {
    await register('Zeynep', 'parola1');
    await login('Zeynep', 'parola1');

    logout();

    expect(currentUser()).toBeNull();
  });

  it('farklı kullanıcılara farklı kimlik verir', async () => {
    const first = await register('birinci', 'parola1');
    const second = await register('ikinci', 'parola1');

    expect(first.id).not.toBe(second.id);
  });

  it('parolayı düz metin olarak saklamaz', async () => {
    await register('Zeynep', 'cok-gizli-parola');

    expect(stored()).not.toContain('cok-gizli-parola');
  });

  it('parolayı 16 baytlık tuzla PBKDF2-SHA256 210000 tur türetir', async () => {
    const bits = vi.spyOn(crypto.subtle, 'deriveBits');
    const keys = vi.spyOn(crypto.subtle, 'deriveKey');

    await register('Zeynep', 'parola1');

    const params = (bits.mock.calls[0] ?? keys.mock.calls[0])?.[0] as Pbkdf2Params;
    expect(params).toMatchObject({ name: 'PBKDF2', hash: 'SHA-256', iterations: 210000 });
    expect(params.salt.byteLength).toBe(16);
  });

  it('Türkçe küçük harfe göre aynı olan kullanıcı adını reddeder', async () => {
    await register('IŞIK', 'parola1');

    await expect(register('ışık', 'parola2')).rejects.toBeInstanceOf(AuthError);
  });

  it.each([
    ['ab', 'parola1'],
    ['a'.repeat(25), 'parola1'],
    ['Zeynep', '12345'],
  ])('sınır dışı girdiyi Türkçe mesajla reddeder: %s / %s', async (username, password) => {
    const error = await rejection(register(username, password));

    expect(error).toBeInstanceOf(AuthError);
    expect(error).toMatchObject({ code: expect.any(String), message: expect.stringMatching(/\S/) });
  });

  it('yanlış parola ve olmayan kullanıcı aynı mesajı verir', async () => {
    await register('Zeynep', 'parola1');
    logout();

    const wrongPassword = await rejection(login('Zeynep', 'yanlis-parola'));
    const unknownUser = await rejection(login('yokboyle', 'parola1'));

    expect(wrongPassword).toBeInstanceOf(AuthError);
    expect(unknownUser.message).toBe(wrongPassword.message);
    expect(currentUser()).toBeNull();
  });
});
