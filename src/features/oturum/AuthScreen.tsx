import { useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { AuthError, login, register, type User } from './auth';
import './auth.css';

type Mode = 'login' | 'register';
type Field = 'username' | 'password';

const ERROR_FIELD: Partial<Record<AuthError['code'], Field>> = {
  'invalid-username': 'username',
  'username-taken': 'username',
  'weak-password': 'password',
  'bad-credentials': 'password',
};

const COPY = {
  login: { submit: 'Giriş yap', toggle: 'Hesabın yok mu? Oluştur', autoComplete: 'current-password' },
  register: { submit: 'Hesap oluştur', toggle: 'Hesabın var mı? Giriş yap', autoComplete: 'new-password' },
} as const;

function fieldError(field: Field, value: string, mode: Mode): string | null {
  const length = field === 'username' ? value.trim().length : value.length;
  if (length === 0) return field === 'username' ? 'Kullanıcı adını yaz.' : 'Parolanı yaz.';
  if (mode === 'login') return null;
  if (field === 'username' && (length < 3 || length > 24)) return 'Kullanıcı adı 3–24 karakter olmalı.';
  if (field === 'password' && length < 6) return 'Parola en az 6 karakter olmalı.';
  return null;
}

export function AuthScreen({ onSignedIn }: { onSignedIn: (user: User) => void }) {
  const [mode, setMode] = useState<Mode>('login');
  const [values, setValues] = useState({ username: '', password: '' });
  const [errors, setErrors] = useState<Partial<Record<Field, string | null>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inflight = useRef(false);
  const fields = useRef<Partial<Record<Field, HTMLInputElement | null>>>({});

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (inflight.current) return;
    const found = {
      username: fieldError('username', values.username, mode),
      password: fieldError('password', values.password, mode),
    };
    const invalid = found.username ? 'username' : found.password ? 'password' : null;
    // Alana odaklanmadan önce hata metni DOM'da olmalı; ekran okuyucu ikisini birlikte okur.
    flushSync(() => {
      setErrors(found);
      setFormError(null);
    });
    if (invalid) return fields.current[invalid]?.focus();

    inflight.current = true;
    setBusy(true);
    try {
      const action = mode === 'login' ? login : register;
      onSignedIn(await action(values.username, values.password));
    } catch (error) {
      flushSync(() => setFormError(error instanceof AuthError ? error.message : 'Bir şeyler ters gitti. Tekrar dene.'));
      const field = error instanceof AuthError ? ERROR_FIELD[error.code] : undefined;
      if (field) fields.current[field]?.focus();
    } finally {
      inflight.current = false;
      setBusy(false);
    }
  }

  // Basışta alan odağını korur: blur ile araya giren hata satırı düğmeyi kaydırıp tıklamayı düşürmesin.
  const keepFocus = (event: MouseEvent) => event.preventDefault();

  function input(field: Field, label: string, type: string, autoComplete: string) {
    const id = `auth-${field}`;
    const error = errors[field];
    return (
      <div className="field">
        <label htmlFor={id}>{label}</label>
        <input
          id={id}
          ref={(element) => {
            fields.current[field] = element;
          }}
          type={type}
          autoComplete={autoComplete}
          autoCapitalize="none"
          spellCheck={false}
          autoFocus={field === 'username'}
          value={values[field]}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(event) => setValues({ ...values, [field]: event.target.value })}
          // Boş alandan ayrılırken uyarı verilmez: araya giren satır tıklanan düğmeyi kaydırır.
          onBlur={() => values[field] && setErrors((old) => ({ ...old, [field]: fieldError(field, values[field], mode) }))}
        />
        {error && (
          <p className="field-error" id={`${id}-error`} role="alert">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <main className="auth">
      <h1>Tuval</h1>
      <form onSubmit={submit} noValidate>
        {input('username', 'Kullanıcı adı', 'text', 'username')}
        {input('password', 'Parola', 'password', COPY[mode].autoComplete)}
        {formError && (
          <p className="field-error" role="alert">
            {formError}
          </p>
        )}
        <button type="submit" className="button button-primary" aria-disabled={busy} onMouseDown={keepFocus}>
          {COPY[mode].submit}
        </button>
      </form>
      <button
        type="button"
        className="button button-quiet auth-toggle"
        onMouseDown={keepFocus}
        onClick={() => {
          setMode(mode === 'login' ? 'register' : 'login');
          setErrors({});
          setFormError(null);
        }}
      >
        {COPY[mode].toggle}
      </button>
    </main>
  );
}
