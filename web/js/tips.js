// Dicas: um folheto pendurado no cordão, perto da coisa de que fala. Uma por visita, cada uma uma vez só, e nunca com a música tocando.
// O que já foi visto fica em opt.tips. Igual a Tips.java; os textos estão em shared/apresenta.json.
import * as perfil from './perfil.js';

const ROPE = '<svg class="cordao" viewBox="0 0 240 40" aria-hidden="true"><path d="M-60 2Q120 34 300 2" fill="none" stroke="#b89a68" stroke-width="2.4"/><g fill="#c98f52" stroke="#1c0c08" stroke-width="1.6"><path d="M43 8H53L52 38H44Z"/><path d="M187 8H197L196 38H188Z"/></g><path d="M42 19H54M186 19H198" stroke="#77706f" stroke-width="2.4"/></svg>';

export class Tips {
  #used = false; #now = null;
  constructor(texts, seen, save) { Object.assign(this, { texts, seen, save }); }
  /** Pendura a primeira que falta ver, em ordem, dentro de host. */
  offer(host, ids) {
    const id = !this.#used && !this.#now && ids.find(i => !this.seen().includes(i));
    if (!id) return;
    this.#used = true;
    this.save([...this.seen(), id]);
    this.show(host, ...this.texts.tips[id], id);
  }
  show(host, title, text, id = 'aviso') {
    this.close();
    const box = document.createElement('aside'), h = document.createElement('h3'), p = document.createElement('p'), ok = document.createElement('button');
    box.className = 'folheto'; box.dataset.dica = id; box.setAttribute('aria-label', title);
    h.textContent = title; p.textContent = text; p.setAttribute('role', 'status');
    ok.type = 'button'; ok.className = 'principal'; ok.textContent = this.texts.ok; ok.onclick = () => { this.close(); host.querySelector('button:not(:disabled)')?.focus({ preventScroll: true }); };
    box.innerHTML = ROPE;
    box.append(perfil.wear(document.createElement('i'), 'radio'), h, p, ok);
    host.prepend(box);
    host.classList.add('com-dica');
    if (host.matches('dialog')) host.addEventListener('close', () => this.close(host), { once: true });
    this.#now = { box, host };
  }
  /** Um convite, com sim e não: aparece mesmo que já tenha havido dica nesta visita. */
  ask(host, title, text, [yes, go], no) {
    this.show(host, title, text, 'treino');
    const { box } = this.#now, stay = box.querySelector('button'), b = document.createElement('button');
    b.type = 'button'; b.className = 'principal'; b.textContent = yes; b.onclick = () => { this.close(); go(); };
    stay.className = 'outra'; stay.textContent = no; stay.before(b);
  }
  close(host) {
    if (!this.#now || host && this.#now.host !== host) return;
    this.#now.box.remove(); this.#now.host.classList.remove('com-dica');
    this.#now = null;
  }
}
