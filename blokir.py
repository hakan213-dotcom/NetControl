import sys
import pydivert

ip = sys.argv[1]
if not ip.startswith("192.168.137."):
    sys.exit("Hanya untuk IP perangkat di hotspot (192.168.137.x)")

aturan = f"ip.SrcAddr == {ip} or ip.DstAddr == {ip}"
with pydivert.WinDivert(aturan, layer=pydivert.Layer.NETWORK_FORWARD,
                        flags=pydivert.Flag.DROP):
    input(f"{ip} sedang diblokir. Tekan Enter untuk membuka blokir...")