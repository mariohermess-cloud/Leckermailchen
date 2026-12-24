import { feld, h } from './elemente';
import { rechtslink } from './recht';

export interface Kontakt {
  name: string;
  email: string;
  telefon: string;
}

/** Name, E-Mail und Telefon; schreibt direkt in `k`, damit die Eingaben einen Neuaufbau überstehen. */
export function kontaktFelder(k: Kontakt): HTMLElement {
  const eingabe = (name: keyof Kontakt, attrs: Record<string, string | number | boolean>) => {
    const i = h('input', { value: k[name], name, 'data-fokus': `kontakt-${name}`, ...attrs });
    i.addEventListener('input', () => (k[name] = i.value));
    return i;
  };
  return h(
    'div',
    { class: 'kontakt' },
    feld('Dein Name', eingabe('name', { type: 'text', autocomplete: 'name', required: true, maxlength: 100 })),
    feld('E-Mail', eingabe('email', { type: 'email', autocomplete: 'email', required: true, maxlength: 160 })),
    feld('Telefon (freiwillig)', eingabe('telefon', { type: 'tel', autocomplete: 'tel', maxlength: 40 })),
    h('p', { class: 'hinweis' }, 'Wir nutzen deine Angaben nur für diese Anfrage. ', rechtslink('datenschutz')),
  );
}

export function kontaktFehler(k: Kontakt): string {
  if (!k.name.trim()) return 'Bitte gib deinen Namen an.';
  return /^\S+@\S+\.\S+$/.test(k.email.trim()) ? '' : 'Bitte prüfe deine E-Mail-Adresse.';
}
