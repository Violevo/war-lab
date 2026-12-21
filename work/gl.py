import struct
import zipfile

z = zipfile.ZipFile("work/Clash.apk")


def u(i):
    return struct.unpack_from("<I", a, i)[0]


def v(i):
    return struct.unpack_from("<H", a, i)[0]


def rel(i):
    return i + u(i)


def obj(p):
    b = p - struct.unpack_from("<i", a, p)[0]
    return [p + v(b + j) if v(b + j) else 0 for j in range(4, v(b), 2)]


def vec(p):
    return [rel(p + j * 4 + 4) for j in range(u(p))]


def gl(name):
    global a
    data = z.read("assets/sc3d/" + name + ".glb")
    n = struct.unpack_from("<I", data, 12)[0]
    a = data[20 : 20 + n]
    return obj(u(0)), data[28 + n :]
