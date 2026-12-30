// A ponte entre Motor.java e o separador nativo (shared/ouvido/nativo.c). Os endereços andam pelo Java como long; os vetores são sempre de bytes, na ordem do processador.
#include "../../shared/ouvido/nativo.c"
typedef const struct Table *Env;             // da tabela do JNI, só o que se usa, pela posição que a especificação lhe dá
struct Table { void *a[171]; int (*size)(Env *, void *); void *b[50]; void *(*hold)(Env *, void *, u8 *); void (*drop)(Env *, void *, void *, int); };
_Static_assert(__builtin_offsetof(struct Table, hold) == 222 * sizeof(void *), "GetPrimitiveArrayCritical");
#define JAVA(type, name) __attribute__((visibility("default"))) type Java_br_guitarrero_Motor_##name
#define AT(type, x) ((type *) (usize) (x))
#define KEEP 2                               // JNI_ABORT: nada mudou, não precisa copiar de volta

JAVA(long long, song)(Env *e, void *c, int n, int nets, float gain, void *tab) {
	void *t = (*e)->hold(e, tab, 0);
	Song *g = t ? song(n, nets, t) : 0;
	if (t) (*e)->drop(e, tab, t, KEEP);
	if (g) g->gain = gain;
	return (usize) g;
}
JAVA(unsigned char, sound)(Env *e, void *c, long long g, int at, void *pcm) {      // amostras de 16 bits, esquerda e direita intercaladas
	i16 *p = (*e)->hold(e, pcm, 0);
	if (!p) return 0;
	int n = (*e)->size(e, pcm) / 2, all = AT(Song, g)->n * 2;
	for (int i = 0; i < n && at * 2 + i < all; i++) AT(Song, g)->pcm[at * 2 + i] = p[i];
	(*e)->drop(e, pcm, p, KEEP);
	return 1;
}
JAVA(long long, net)(Env *e, void *c, void *file) {
	int n = (*e)->size(e, file);
	void *p = (*e)->hold(e, file, 0);
	Net *net_ = p ? net(p, n) : 0;
	if (p) (*e)->drop(e, file, p, KEEP);
	return (usize) net_;
}
JAVA(long long, job)(Env *e, void *c, long long g, int most) { return (usize) job(AT(Song, g), most); }
JAVA(void, place)(Env *e, void *c, long long b, int i, long long n) { place(AT(Job, b), i, AT(Net, n)); }
JAVA(long long, desk)(Env *e, void *c) { return (usize) desk(); }
JAVA(int, count)(Env *e, void *c, long long g) { return AT(Song, g)->count; }
JAVA(int, length)(Env *e, void *c, long long g, int s) { return length(AT(Song, g), s); }
JAVA(int, next)(Env *e, void *c, long long b, int s) { return next(AT(Job, b), s); }
JAVA(int, phase)(Env *e, void *c, long long b, int f) { return phase(AT(Job, b), f); }
JAVA(unsigned char, chunk)(Env *e, void *c, long long b, long long m, int f, int k) { return chunk(AT(Job, b), AT(Desk, m), f, k) != 0; }
JAVA(unsigned char, pack)(Env *e, void *c, long long b, int i, void *whole, void *thin) {
	void *w = (*e)->hold(e, whole, 0), *t = (*e)->hold(e, thin, 0);
	if (w && t) pack(AT(Job, b), i, w, t);
	if (t) (*e)->drop(e, thin, t, 0);
	if (w) (*e)->drop(e, whole, w, 0);
	return w && t;
}
JAVA(unsigned char, resume)(Env *e, void *c, long long g, void *thin) {
	int n = (*e)->size(e, thin) / 2 / AT(Song, g)->nets;
	void *t = (*e)->hold(e, thin, 0);
	if (!t) return 0;
	resume(AT(Song, g), t, n);
	(*e)->drop(e, thin, t, KEEP);
	return 1;
}
JAVA(void, shut)(Env *e, void *c, long long n) { shut(AT(Net, n)); }
JAVA(void, free)(Env *e, void *c, long long p) { free(AT(void, p)); }
