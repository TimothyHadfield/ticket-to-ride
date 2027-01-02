// Mirror for tests/deepttr-arena.js mirror (docs/deepttr-plan.md): DeepTTR's own engine is given OUR deal and our
// shuffles, then told every move. It answers with what its own code says the seat sees, which moves are legal and the
// final score, so our bridge is compared with the original on whole games. Built on GitHub runners only, as an example
// of its engine crate. One JSON line in, one JSON line out.
use deepttr_core::obs::Obs;
use deepttr_core::state::{event, Event, Phase, State, NONE};
use deepttr_core::{GameRng, Map, Xoshiro};
use serde_json::{json, Value};
use std::io::{BufRead, Write};

/// The random numbers of our js/engine.js.
struct Ours(u32);
impl Ours {
    fn next(&mut self) -> f64 {
        self.0 = self.0.wrapping_add(0x6D2B_79F5);
        let s = self.0;
        let mut t = (s ^ (s >> 15)).wrapping_mul(s | 1);
        t ^= t.wrapping_add((t ^ (t >> 7)).wrapping_mul(t | 61));
        (t ^ (t >> 14)) as f64 / 4294967296.0
    }
}
impl GameRng for Ours {
    fn below(&mut self, n: u32) -> u32 {
        (self.next() * n as f64) as u32
    }
    fn shuffle(&mut self, xs: &mut [u8]) {
        for i in (1..xs.len()).rev() {
            let j = self.below(i as u32 + 1) as usize;
            xs.swap(i, j);
        }
    }
}

fn bytes(v: &Value) -> Vec<u8> {
    v.as_array().unwrap().iter().map(|x| x.as_u64().unwrap() as u8).collect()
}

fn deal(map: &Map, d: &Value) -> (State, Ours) {
    let n = d["n"].as_u64().unwrap() as usize;
    let first = d["first"].as_u64().unwrap() as u8;
    let mut s = State::new(map, n, &mut Xoshiro::new(1));
    s.current = first;
    s.opening_first = first;
    for p in 0..n {
        s.hand[p].copy_from_slice(&bytes(&d["hands"][p]));
        s.opening_dealt[p].copy_from_slice(&bytes(&d["dealt"][p]));
    }
    s.pending = s.opening_dealt[first as usize];
    s.face_up.copy_from_slice(&bytes(&d["face_up"]));
    s.deck.set(&bytes(&d["deck"]));
    s.discard.set(&bytes(&d["discard"]));
    s.ticket_deck.set(&bytes(&d["ticket_deck"]));
    s.deck_shuffles = 0;
    s.events = [Event::default(); 32];
    s.events_total = 0;
    for _ in 0..d["wipes"].as_u64().unwrap() {
        s.events[s.events_total as usize] = Event { actor: first, kind: event::FACE_UP_WIPE, a: 0, b: 0 };
        s.events_total += 1;
    }
    (s, Ours(d["rng"].as_u64().unwrap() as u32))
}

fn main() {
    let map = Map::usa();
    let (mut s, mut rng) = (State::new(map, 2, &mut Xoshiro::new(1)), Ours(1));
    let stdout = std::io::stdout();
    for line in std::io::stdin().lock().lines() {
        let q: Value = serde_json::from_str(&line.unwrap()).unwrap();
        let out = if q.get("new").is_some() {
            (s, rng) = deal(map, &q["new"]);
            json!({"ok": 1})
        } else if let Some(a) = q.get("act") {
            let a = a.as_i64().unwrap();
            if a < 0 {
                s.pass();
            } else if s.is_legal(map, a as usize) {
                s.step(map, a as usize, &mut rng);
            } else {
                println!("{}", json!({"error": format!("illegal {}", map.describe(a as usize))}));
                continue;
            }
            let n = s.n();
            json!({"over": s.phase == Phase::Over, "current": s.current, "row": s.face_up.iter().map(|&c| if c == NONE { 9 } else { c }).collect::<Vec<_>>(),
                   "deck": s.deck.len(), "hands": s.hand[..n].to_vec()})
        } else if q.get("end").is_some() {
            let (f, n) = (s.finalize(map), s.n());
            json!({"total": f.total[..n].to_vec(), "winners": f.winners().collect::<Vec<_>>()})
        } else {
            let o = Obs::of(map, &s, q["obs"].as_u64().unwrap() as usize);
            json!({"routes": o.routes, "cities": o.cities, "tickets": o.tickets, "players": o.players, "global": o.global,
                   "slots": o.slots, "offer": o.offer, "events": o.events, "legal": o.legal})
        };
        let mut w = stdout.lock();
        writeln!(w, "{out}").unwrap();
        w.flush().unwrap();
    }
}
