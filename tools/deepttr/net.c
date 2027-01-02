// Runs DeepTTR's small network in the browser: our own code, written for exactly this one net (docs/deepttr-plan.md).
// One position in, 422 numbers out. No outside code, no imports. Built by .github/workflows/deepttr-build.yml with
// tools/deepttr/build.sh; the file it reads is written by tools/deepttr/build.py, which lists the same parts in the
// same order. Weights come as 8-bit numbers with one scale per row and are turned into normal numbers on loading.
#include <wasm_simd128.h>
typedef unsigned char u8;
typedef signed char i8;
typedef unsigned int u32;
typedef v128_t v4;
#define OUT(name) __attribute__((export_name(name)))
#define D 256
#define N 209
#define NP 216 /* N filled up to whole panels of 8 */
#define HEADS 4
#define DH 64
#define LAYERS 6
#define CLAIMS 408
enum { ROUTES = 0, CITIES = 100, TICKETS = 136, SEATS = 166, TABLE = 171, SLOTS = 172, EVENTS = 177 };

extern u8 __heap_base;
static u8 *top = 0;
static void *get(u32 n) {
  if (!top) top = &__heap_base;
  top = (u8 *)(((u32)top + 15) & ~15u);
  void *p = top;
  top += n;
  u32 have = __builtin_wasm_memory_size(0);
  u32 want = ((u32)top + 65535) >> 16;
  if (want > have && __builtin_wasm_memory_grow(0, want - have) == (u32)-1) __builtin_trap();
  return p;
}
static float *floats(u32 n) { return (float *)get(4 * n); }

// ---------------------------------------------------------------- small mathematics
static inline v4 vexp(v4 x) { // e^x, relative error about 1e-7
  x = wasm_f32x4_max(wasm_f32x4_min(x, wasm_f32x4_splat(88.0f)), wasm_f32x4_splat(-87.0f));
  v4 k = wasm_f32x4_floor(wasm_f32x4_add(wasm_f32x4_mul(x, wasm_f32x4_splat(1.44269504088896341f)), wasm_f32x4_splat(0.5f)));
  x = wasm_f32x4_sub(x, wasm_f32x4_mul(k, wasm_f32x4_splat(0.693359375f)));
  x = wasm_f32x4_add(x, wasm_f32x4_mul(k, wasm_f32x4_splat(2.12194440e-4f)));
  static const float c[5] = {1.3981999507e-3f, 8.3334519073e-3f, 4.1665795894e-2f, 1.6666665459e-1f, 5.0000001201e-1f};
  v4 y = wasm_f32x4_splat(1.9875691500e-4f);
  for (int i = 0; i < 5; i++) y = wasm_f32x4_add(wasm_f32x4_mul(y, x), wasm_f32x4_splat(c[i]));
  y = wasm_f32x4_add(wasm_f32x4_add(wasm_f32x4_mul(y, wasm_f32x4_mul(x, x)), x), wasm_f32x4_splat(1.0f));
  return wasm_f32x4_mul(y, wasm_i32x4_shl(wasm_i32x4_add(wasm_i32x4_trunc_sat_f32x4(k), wasm_i32x4_splat(127)), 23));
}
static void gelu(float *x, int n) { // x/2 (1 + erf(x / sqrt 2)); erf by Abramowitz and Stegun 7.1.26, error under 1.5e-7
  static const float c[5] = {1.061405429f, -1.453152027f, 1.421413741f, -0.284496736f, 0.254829592f};
  const v4 one = wasm_f32x4_splat(1.0f);
  for (int i = 0; i < n; i += 4) {
    v4 a = wasm_v128_load(x + i), z = wasm_f32x4_mul(a, wasm_f32x4_splat(0.70710678118654752f)), s = wasm_f32x4_abs(z);
    v4 t = wasm_f32x4_div(one, wasm_f32x4_add(one, wasm_f32x4_mul(s, wasm_f32x4_splat(0.3275911f))));
    v4 p = wasm_f32x4_splat(c[0]);
    for (int k = 1; k < 5; k++) p = wasm_f32x4_add(wasm_f32x4_mul(p, t), wasm_f32x4_splat(c[k]));
    v4 e = wasm_f32x4_sub(one, wasm_f32x4_mul(wasm_f32x4_mul(p, t), vexp(wasm_f32x4_neg(wasm_f32x4_mul(s, s)))));
    e = wasm_v128_or(e, wasm_v128_and(z, wasm_i32x4_splat((int)0x80000000)));
    wasm_v128_store(x + i, wasm_f32x4_mul(wasm_f32x4_mul(a, wasm_f32x4_splat(0.5f)), wasm_f32x4_add(one, e)));
  }
}
static void softmax(float *x, int n) { // n places, filled up to 8s with anything
  float top1 = x[0], sum = 0;
  for (int i = 1; i < n; i++) if (x[i] > top1) top1 = x[i];
  const v4 m = wasm_f32x4_splat(top1);
  for (int i = 0; i < n; i += 4) wasm_v128_store(x + i, vexp(wasm_f32x4_sub(wasm_v128_load(x + i), m)));
  for (int i = 0; i < n; i++) sum += x[i];
  const v4 k = wasm_f32x4_splat(1.0f / sum);
  for (int i = 0; i < n; i += 4) wasm_v128_store(x + i, wasm_f32x4_mul(wasm_v128_load(x + i), k));
}

// ---------------------------------------------------------------- matrices: outputs in panels of 8, [panel][input][8]
typedef struct { int outs, ins; float *w, *b; } Mat;
static inline void rows4(const float *x, int ldx, const float *w, int ins, float *o) {
  v4 a0 = wasm_f32x4_splat(0), a1 = a0, b0 = a0, b1 = a0, c0 = a0, c1 = a0, d0 = a0, d1 = a0;
  const float *y = x + ldx, *z = y + ldx, *u = z + ldx;
  for (int i = 0; i < ins; i++, w += 8) {
    const v4 p = wasm_v128_load(w), q = wasm_v128_load(w + 4);
    v4 s = wasm_v128_load32_splat(x + i);
    a0 = wasm_f32x4_add(a0, wasm_f32x4_mul(s, p)); a1 = wasm_f32x4_add(a1, wasm_f32x4_mul(s, q));
    s = wasm_v128_load32_splat(y + i);
    b0 = wasm_f32x4_add(b0, wasm_f32x4_mul(s, p)); b1 = wasm_f32x4_add(b1, wasm_f32x4_mul(s, q));
    s = wasm_v128_load32_splat(z + i);
    c0 = wasm_f32x4_add(c0, wasm_f32x4_mul(s, p)); c1 = wasm_f32x4_add(c1, wasm_f32x4_mul(s, q));
    s = wasm_v128_load32_splat(u + i);
    d0 = wasm_f32x4_add(d0, wasm_f32x4_mul(s, p)); d1 = wasm_f32x4_add(d1, wasm_f32x4_mul(s, q));
  }
  wasm_v128_store(o, a0); wasm_v128_store(o + 4, a1); wasm_v128_store(o + 8, b0); wasm_v128_store(o + 12, b1);
  wasm_v128_store(o + 16, c0); wasm_v128_store(o + 20, c1); wasm_v128_store(o + 24, d0); wasm_v128_store(o + 28, d1);
}
static inline void rows1(const float *x, const float *w, int ins, float *o) {
  v4 a0 = wasm_f32x4_splat(0), a1 = a0;
  for (int i = 0; i < ins; i++, w += 8) {
    const v4 s = wasm_v128_load32_splat(x + i);
    a0 = wasm_f32x4_add(a0, wasm_f32x4_mul(s, wasm_v128_load(w))); a1 = wasm_f32x4_add(a1, wasm_f32x4_mul(s, wasm_v128_load(w + 4)));
  }
  wasm_v128_store(o, a0); wasm_v128_store(o + 4, a1);
}
// y[r][k] = sum x[r][i] w[k][i] + b[k]
static void mul(const float *x, int ldx, int n, const Mat *m, float *y, int ldy) {
  float o[32] __attribute__((aligned(16)));
  for (int k = 0; k < m->outs; k += 8) {
    const float *w = m->w + k * m->ins;
    const int wide = m->outs - k < 8 ? m->outs - k : 8;
    for (int r = 0; r < n;) {
      const int h = n - r >= 4 ? 4 : 1;
      if (h == 4) rows4(x + r * ldx, ldx, w, m->ins, o); else rows1(x + r * ldx, w, m->ins, o);
      for (int j = 0; j < h; j++, r++) for (int i = 0; i < wide; i++) y[r * ldy + k + i] = o[8 * j + i] + (m->b ? m->b[k + i] : 0);
    }
  }
}

// ---------------------------------------------------------------- the net's file
static const u8 *rd;
static u8 *file_at;
static u32 file_len;
static float f32(void) { union { u8 b[4]; float f; } x; for (int i = 0; i < 4; i++) x.b[i] = rd[i]; rd += 4; return x.f; }
static float *vec(int n) { float *v = floats(n); for (int i = 0; i < n; i++) v[i] = f32(); return v; }
static float *table(int rows, int cols) { // rows of numbers, kept as they are
  float *s = vec(rows), *t = floats(rows * cols);
  for (int i = 0; i < rows * cols; i++) t[i] = s[i / cols] * (float)(i8)rd[i];
  rd += rows * cols;
  return t;
}
static Mat mat(int outs, int ins) {
  Mat m = {outs, ins, 0, 0};
  float *s = vec(outs);
  const int wide = (outs + 7) & ~7;
  m.w = floats(wide * ins);
  for (int i = 0; i < wide * ins; i++) m.w[i] = 0;
  for (int k = 0; k < outs; k++) for (int i = 0; i < ins; i++) m.w[(k & ~7) * ins + i * 8 + (k & 7)] = s[k] * (float)(i8)rd[k * ins + i];
  rd += outs * ins;
  m.b = vec(outs);
  return m;
}

static Mat route_in, city_in, ticket_in, seat_in, table_in, ctx, claim_out, slot_out, table_out, keep1, keep2;
static float *route_id, *city_id, *ticket_id, *seat_id, *slot_card, *slot_pos, *ev[6], *color, *keep_size, *lnf_w, *lnf_b;
static struct { float *w1, *b1, *w2, *b2; Mat qkv, proj, fc1, fc2; } L[LAYERS];
static float *bias; // [head][token][token, filled up]
static const u8 *claim_route, *claim_color;
static float *X, *Y, *Q, *S, *A, *P, *F, *in, *out;

OUT("room") u8 *room(u32 n) { file_len = n; return file_at = get(n); }
OUT("input") float *input(void) { return in; }
OUT("start") int start(void) {
  rd = file_at;
  if (rd[0] != 'T' || rd[1] != 'T' || rd[2] != 'R' || rd[3] != '1') return 0;
  rd += 4;
  route_in = mat(D, 36); route_id = table(100, D);
  city_in = mat(D, 8); city_id = table(36, D);
  ticket_in = mat(D, 5); ticket_id = table(30, D);
  seat_in = mat(D, 40); seat_id = table(5, D);
  table_in = mat(D, 58);
  slot_card = table(10, D); slot_pos = table(5, D);
  static const int kinds[6] = {10, 6, 10, 101, 8, 32};
  for (int i = 0; i < 6; i++) ev[i] = table(kinds[i], D);
  float *rel = vec(17 * HEADS);
  for (int i = 0; i < LAYERS; i++) {
    L[i].w1 = vec(D); L[i].b1 = vec(D); L[i].qkv = mat(3 * D, D); L[i].proj = mat(D, D);
    L[i].w2 = vec(D); L[i].b2 = vec(D); L[i].fc1 = mat(4 * D, D); L[i].fc2 = mat(D, 4 * D);
  }
  lnf_w = vec(D); lnf_b = vec(D);
  color = table(8, D); ctx = mat(D, D); claim_out = mat(1, D); slot_out = mat(1, D); table_out = mat(2, D);
  keep1 = mat(D, 2 * D); keep2 = mat(1, D); keep_size = vec(4);
  bias = floats(HEADS * N * NP);
  for (int h = 0; h < HEADS; h++) for (int i = 0; i < N; i++) for (int j = 0; j < NP; j++) bias[(h * N + i) * NP + j] = j < N ? rel[rd[i * N + j] * HEADS + h] : 0;
  rd += N * N;
  claim_route = rd; claim_color = rd + CLAIMS; rd += 2 * CLAIMS;
  X = floats(N * D); Y = floats(N * D); Q = floats(N * 3 * D); S = floats(N * NP); A = floats(N * D);
  P = floats(NP * DH > N * DH ? NP * DH : N * DH); F = floats((N > CLAIMS / 4 ? N : CLAIMS / 4) * 4 * D);
  in = floats(4296 + 168); out = floats(424);
  return rd == file_at + file_len;
}

// ---------------------------------------------------------------- one position
static void norm(const float *x, float *y, int n, const float *w, const float *b) {
  for (int r = 0; r < n; r++, x += D, y += D) {
    float m = 0, v = 0;
    for (int i = 0; i < D; i++) m += x[i];
    m /= D;
    for (int i = 0; i < D; i++) v += (x[i] - m) * (x[i] - m);
    const float k = 1.0f / __builtin_sqrtf(v / D + 1e-5f);
    for (int i = 0; i < D; i++) y[i] = (x[i] - m) * k * w[i] + b[i];
  }
}
static void plus(float *x, const float *y, int n) { for (int i = 0; i < n; i++) x[i] += y[i]; }
static void attention(int l) {
  norm(X, Y, N, L[l].w1, L[l].b1);
  mul(Y, D, N, &L[l].qkv, Q, 3 * D);
  for (int h = 0; h < HEADS; h++) {
    const float *q = Q + h * DH, *k = Q + D + h * DH, *v = Q + 2 * D + h * DH;
    for (int i = 0; i < NP * DH; i++) P[i] = 0;
    for (int t = 0; t < N; t++) for (int i = 0; i < DH; i++) P[(t & ~7) * DH + i * 8 + (t & 7)] = k[t * 3 * D + i] * 0.125f;
    const Mat keys = {NP, DH, P, 0};
    mul(q, 3 * D, N, &keys, S, NP);
    plus(S, bias + h * N * NP, N * NP);
    for (int t = 0; t < N; t++) { float *s = S + t * NP; softmax(s, N); }
    for (int t = 0; t < N; t++) for (int i = 0; i < DH; i++) P[(i & ~7) * N + t * 8 + (i & 7)] = v[t * 3 * D + i];
    const Mat values = {DH, N, P, 0};
    mul(S, NP, N, &values, A + h * DH, D);
  }
  mul(A, D, N, &L[l].proj, Y, D);
  plus(X, Y, N * D);
}
static void thinking(int l) {
  norm(X, Y, N, L[l].w2, L[l].b2);
  mul(Y, D, N, &L[l].fc1, F, 4 * D);
  gelu(F, N * 4 * D);
  mul(F, 4 * D, N, &L[l].fc2, Y, D);
  plus(X, Y, N * D);
}
static void tokens(const float *x, int f, int at, int n, const Mat *m, const float *id) {
  mul(x, f, n, m, X + at * D, D);
  if (id) plus(X + at * D, id, n * D);
}
OUT("run") float *run(void) {
  const float *r = in, *c = r + 3600, *t = c + 288, *p = t + 150, *g = p + 200;
  const int *slots = (const int *)(g + 58), *offer = slots + 5, *e = offer + 3;
  tokens(r, 36, ROUTES, 100, &route_in, route_id);
  tokens(c, 8, CITIES, 36, &city_in, city_id);
  tokens(t, 5, TICKETS, 30, &ticket_in, ticket_id);
  tokens(p, 40, SEATS, 5, &seat_in, seat_id);
  tokens(g, 58, TABLE, 1, &table_in, 0);
  for (int i = 0; i < 5; i++) for (int k = 0; k < D; k++) X[(SLOTS + i) * D + k] = slot_card[slots[i] * D + k] + slot_pos[i * D + k];
  for (int i = 0; i < 32; i++, e += 5) {
    const int n = e[4] > 7 ? 7 : e[4];
    for (int k = 0; k < D; k++) X[(EVENTS + i) * D + k] = ev[0][e[0] * D + k] + ev[1][e[1] * D + k] + ev[2][e[2] * D + k] + ev[3][e[3] * D + k] + ev[4][n * D + k] + ev[5][i * D + k];
  }
  for (int l = 0; l < LAYERS; l++) { attention(l); thinking(l); }
  norm(X, X, N, lnf_w, lnf_b);
  const float *hg = X + TABLE * D;
  // claims: route, colour and table together
  float *w = A; // D numbers
  mul(hg, D, 1, &ctx, w, D);
  for (int i = 0; i < CLAIMS; i++) for (int k = 0; k < D; k++) F[i * D + k] = X[claim_route[i] * D + k] + color[claim_color[i] * D + k] + w[k];
  gelu(F, CLAIMS * D);
  mul(F, D, CLAIMS, &claim_out, out, 1);
  mul(X + SLOTS * D, D, 5, &slot_out, out + CLAIMS, 1);
  mul(hg, D, 1, &table_out, out + CLAIMS + 5, 2);
  // tickets on offer: each scored beside the table, a choice is the sum of its tickets
  float s[3];
  for (int i = 0; i < 3; i++) for (int k = 0; k < D; k++) { F[i * 2 * D + k] = offer[i] < 30 ? X[(TICKETS + offer[i]) * D + k] : 0; F[i * 2 * D + D + k] = hg[k]; }
  mul(F, 2 * D, 3, &keep1, A, D);
  gelu(A, 3 * D);
  mul(A, D, 3, &keep2, s, 1);
  for (int m = 1; m < 8; m++) {
    const int a = m & 1, b = m >> 1 & 1, d = m >> 2 & 1;
    out[CLAIMS + 7 + m - 1] = a * s[0] + b * s[1] + d * s[2] + keep_size[a + b + d];
  }
  return out;
}
