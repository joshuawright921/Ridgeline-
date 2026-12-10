"""Write the synthetic DTED tiles the tests use. Nothing here is real terrain.

    python test/make_fixtures.py

Creates, in the test folder:
  n38w105.dt1      DTED1, flat 1800 m with a 300 m north-south wall at 104.5 W,
                   one negative cell and one void cell
  l1_n38w105.dt1   DTED1, flat 1500 m
  l2_n38w105.dt2   DTED2, flat 2000 m with a 10 x 10 void block
"""
import os
import struct

HERE = os.path.dirname(os.path.abspath(__file__))
VOID = -32767


def write(name, lat_s, lon_w, n, interval_tenths, fn):
    """Minimal DTED: UHL + blank DSI + blank ACC, then one record per column."""
    def dms(v, width, hemi):
        return f"{int(abs(v)):0{width}d}0000{hemi}"

    uhl = (b"UHL1"
           + dms(lon_w, 3, 'W' if lon_w < 0 else 'E').encode()
           + dms(lat_s, 3, 'S' if lat_s < 0 else 'N').encode()
           + f"{interval_tenths:04d}".encode() + f"{interval_tenths:04d}".encode()
           + b"0010" + b"U  " + b"TESTREF     " + f"{n:04d}".encode() + f"{n:04d}".encode()
           + b"0" + b" " * 24)
    assert len(uhl) == 80, len(uhl)
    out = bytearray(uhl + b"DSI" + b" " * 645 + b"ACC" + b" " * 2697)
    for c in range(n):
        rec = bytearray([0xAA, 0, 0, 0]) + struct.pack('>HH', c, 0)
        for r in range(n):
            v = fn(c, r)
            rec += struct.pack('>H', (abs(v) | 0x8000) if v < 0 else v)  # signed magnitude
        rec += b"\0\0\0\0"  # checksum (not checked)
        out += rec
    with open(os.path.join(HERE, name), 'wb') as f:
        f.write(out)
    print('wrote', name, len(out), 'bytes')


def ridge(c, r):
    if c == 10 and r == 10:
        return -5
    if c == 20 and r == 20:
        return VOID
    return 1800 + (300 if 598 <= c <= 602 else 0)


def dted2(c, r):
    return VOID if (1000 <= c < 1010 and 1000 <= r < 1010) else 2000


if __name__ == '__main__':
    write('n38w105.dt1', 38, -105, 1201, 30, ridge)
    write('l1_n38w105.dt1', 38, -105, 1201, 30, lambda c, r: 1500)
    write('l2_n38w105.dt2', 38, -105, 3601, 10, dted2)
