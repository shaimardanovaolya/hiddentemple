"""Dev tool: короткие звуки из библиотеки hero-game без перекодирования.

Вырезает целые кадры MP3 из нужного отрезка и при необходимости поднимает громкость без потерь
(сдвиг global_gain в каждой гранулe, шаг 1,5 дБ — тот же приём, что у mp3gain). Исходники не меняются.

  female_inhale.mp3 — вдох из hero-game/assets/Sound/female_inhale_exhale.mp3, 0,00–1,00 с, +12 дБ
                      (в исходнике вдох тихий, а громкость HTML Audio не выше 1). Событие heroineRevealInhale.
  angel_choir.mp3   — hero-game/assets/Sound/level_up.mp3 целиком (ближайшая замена хору из видеореференса;
                      точного совпадения в библиотеке нет). Событие weaponRewardChoir.

Usage: ..\\.venv\\Scripts\\python.exe -I tools/prepare_sounds.py
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LIB = Path(r'C:/Users/sss_o/Desktop/hero-game/assets/Sound')
OUT = ROOT / 'assets' / 'sound'

BITRATES = {1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
            2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]}
RATES = {3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000]}


def skip_id3(b):
    if b[:3] == b'ID3':
        size = (b[6] & 0x7f) << 21 | (b[7] & 0x7f) << 14 | (b[8] & 0x7f) << 7 | (b[9] & 0x7f)
        return 10 + size
    return 0


def frames(b):
    """(offset, length, seconds, header) для каждого кадра Layer III."""
    i = skip_id3(b)
    out = []
    while i + 4 <= len(b):
        h = int.from_bytes(b[i:i + 4], 'big')
        if (h >> 21) & 0x7ff != 0x7ff:
            i += 1
            continue
        ver = (h >> 19) & 3
        layer = (h >> 17) & 3
        br_i = (h >> 12) & 15
        sr_i = (h >> 10) & 3
        if ver == 1 or layer != 1 or br_i in (0, 15) or sr_i == 3:
            i += 1
            continue
        pad = (h >> 9) & 1
        rate = RATES[ver][sr_i]
        br = BITRATES[1 if ver == 3 else 2][br_i] * 1000
        samples = 1152 if ver == 3 else 576
        length = (144 if ver == 3 else 72) * br // rate + pad
        out.append((i, length, samples / rate, h))
        i += length
    return out


def is_info(b, off, h):
    ver = (h >> 19) & 3
    mono = ((h >> 6) & 3) == 3
    side = (17 if mono else 32) if ver == 3 else (9 if mono else 17)
    tag = b[off + 4 + side:off + 8 + side]
    return tag in (b'Xing', b'Info')


def add_gain(frame, steps):
    """Сдвиг global_gain во всех гранулах кадра на steps (1 шаг = 1,5 дБ)."""
    f = bytearray(frame)
    h = int.from_bytes(f[:4], 'big')
    ver = (h >> 19) & 3
    crc = ((h >> 16) & 1) == 0
    nch = 1 if ((h >> 6) & 3) == 3 else 2
    pos = (4 + (2 if crc else 0)) * 8
    if ver == 3:
        pos += 9 + (5 if nch == 1 else 3) + 4 * nch
        grans = 2
    else:
        pos += 8 + (1 if nch == 1 else 2)
        grans = 1

    def get(p, n):
        v = 0
        for k in range(n):
            v = (v << 1) | ((f[(p + k) >> 3] >> (7 - ((p + k) & 7))) & 1)
        return v

    def put(p, n, v):
        for k in range(n):
            bit = (v >> (n - 1 - k)) & 1
            byte, sh = (p + k) >> 3, 7 - ((p + k) & 7)
            f[byte] = (f[byte] & ~(1 << sh)) | (bit << sh)

    for _ in range(grans):
        for _ in range(nch):
            g = pos + 12 + 9
            put(g, 8, max(0, min(255, get(g, 8) + steps)))
            pos += 59 if ver == 3 else 63
    return bytes(f)


def cut(src, dst, t0=0.0, t1=None, gain_db=0.0):
    b = (LIB / src).read_bytes()
    fr = [x for x in frames(b) if not is_info(b, x[0], x[3])]
    steps = round(gain_db / 1.5)
    t = 0.0
    data = bytearray()
    for off, n, dur, _ in fr:
        if t + dur > t0 and (t1 is None or t < t1):
            frame = b[off:off + n]
            data += add_gain(frame, steps) if steps else frame
        t += dur
    (OUT / dst).write_bytes(bytes(data))
    print(dst, len(data), 'bytes', 'from', src, f'{t0:.2f}-{t1 if t1 is not None else t:.2f}s', f'{steps * 1.5:+.1f} dB')


if __name__ == '__main__':
    cut('female_inhale_exhale.mp3', 'female_inhale.mp3', 0.0, 1.0, gain_db=12)
    cut('level_up.mp3', 'angel_choir.mp3')
