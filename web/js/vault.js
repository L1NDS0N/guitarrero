// Tela "Meu progresso": liga e desliga a conta sem senha (cloud.js). Igual a CloudScreen.java.
import { why } from './cloud.js';
import { ask } from './minhas.js';
const $ = s => document.querySelector(s);

export function vaultScreen(cloud, prepare) {
  let left = 0, clock = 0;
  const say = t => { $('#nuvem-aviso').textContent = t; if (t) $('#nuvem-aviso').scrollIntoView({ block: 'nearest' }); };
  const ago = ms => (ms < 90000 ? 'agora há pouco' : ms < 5400000 ? `há ${Math.round(ms / 60000)} minutos` : ms < 129600000 ? `há ${Math.round(ms / 3600000)} horas` : `há ${Math.round(ms / 86400000)} dias`);
  const hide = () => { clearInterval(clock); $('#nuvem-mostra').hidden = true; $('#nuvem-valor').textContent = ''; };       // o código e a chave não ficam na página
  const calm = () => { for (const b of document.querySelectorAll('#nuvem [data-certeza]')) b.textContent = b.dataset.nome; };
  function draw() {
    const on = cloud.on, n = cloud.info.devices;
    $('#nuvem-fora').hidden = on; $('#nuvem-dentro').hidden = !on;
    if (!on) hide();
    if (on) $('#nuvem-estado').textContent = `${cloud.said || (cloud.s.dirty ? 'Falta guardar o que você fez agora.' : `Guardado ${ago(Date.now() - cloud.s.at)}.`)}${n ? ` ${n === 1 ? 'Só este aparelho usa a conta.' : `${n} aparelhos usam a conta.`}` : ''}`;
    else if (cloud.said) say(cloud.said);
    $('#nuvem-outros').disabled = !(n > 1 || cloud.info.rescue);
  }
  function reveal(value, text) {
    $('#nuvem-mostra').hidden = false; $('#nuvem-valor').textContent = value; $('#nuvem-texto').textContent = text;
    $('#nuvem-copiar').textContent = 'Copiar'; $('#nuvem-mostra').scrollIntoView({ block: 'nearest' });
  }
  /** Um pedido por vez, com o servidor talvez dormindo. */
  async function run(go, wait = 'Chamando o servidor... Se ele estava dormindo, leva até um minuto.') {
    const all = [...document.querySelectorAll('#nuvem button:not(#fechar-nuvem)')].filter(b => !b.disabled);
    all.forEach(b => { b.disabled = true; });
    say(wait);
    try { say(await go() ?? ''); } catch (e) { say(why(e)); }
    all.forEach(b => { b.disabled = false; });
    calm(); draw();
  }
  const sure = (id, text, go) => {                         // o que não tem volta pede dois toques
    const b = $(id);
    b.dataset.certeza = ''; b.dataset.nome = b.textContent;
    b.onclick = () => { if (b.textContent === b.dataset.nome) { calm(); b.textContent = text; return; } hide(); run(go); };
  };
  $('#nuvem-ligar').onclick = () => run(async () => { prepare(); await cloud.create(); return 'Pronto! Peça agora uma chave de recuperação, para o caso de perder este aparelho.'; });
  $('#nuvem-entrar').onsubmit = e => { e.preventDefault(); run(async () => { await cloud.join($('#nuvem-codigo').value); $('#nuvem-codigo').value = ''; return 'Pronto! Juntei o progresso deste aparelho com o da conta.'; }); };
  $('#nuvem-outro').onclick = () => run(async () => {
    const { code, ms } = await cloud.code();
    left = Date.now() + ms;
    reveal(code, '');
    const tick = () => { const s = Math.ceil((left - Date.now()) / 1000); if (s <= 0 || !cloud.on) return hide(); $('#nuvem-texto').textContent = `No outro aparelho: Opções, Aparelho, Guardar meu progresso, e digite este código. Vale por ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} e serve uma vez. Não mostre a ninguém: quem o usar entra na sua conta.`; };
    clearInterval(clock); clock = setInterval(tick, 1000); tick();
  });
  $('#nuvem-chave').onclick = () => run(async () => { clearInterval(clock); reveal(await cloud.rescue(), 'Copie e guarde num lugar seu: ela abre a conta se você perder este aparelho. Quem tiver esta chave entra na conta. Ela só aparece agora, e pedir outra cancela esta.'); });
  $('#nuvem-copiar').onclick = async () => { try { await navigator.clipboard.writeText($('#nuvem-valor').textContent); $('#nuvem-copiar').textContent = 'Copiado'; } catch { getSelection().selectAllChildren($('#nuvem-valor')); } };
  sure('#nuvem-sair', 'Desligar mesmo?', async () => { await cloud.leave(); });
  sure('#nuvem-outros', 'Desligar mesmo?', async () => { await cloud.alone(); return 'Só este aparelho continua na conta. A chave de recuperação antiga não vale mais.'; });
  $('#nuvem-apagar').onclick = async () => {               // não tem volta: pergunta de papel, como a do Android
    calm();
    if (await ask({ title: 'Apagar a conta?', text: 'Some da internet o que estava guardado: nome, rosto, recordes e conquistas. Os seus outros aparelhos se desligam dela. O que está neste aparelho fica. Não dá para desfazer.', yes: 'Apagar conta', no: 'Deixar como está' })) { hide(); run(async () => { await cloud.erase(); }); }
  };
  $('#abrir-nuvem').onclick = () => { $('#opcoes').close(); say(''); calm(); draw(); $('#nuvem').showModal(); };
  $('#fechar-nuvem').onclick = () => $('#nuvem').close();
  $('#nuvem').addEventListener('close', () => { hide(); say(''); });
  draw();
  return draw;
}
