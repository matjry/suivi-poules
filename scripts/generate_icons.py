from pathlib import Path
import math
import struct
import zlib

SCALE = 4
BASE = 512


def color(value):
    value = value.lstrip('#')
    return tuple(int(value[index:index + 2], 16) for index in (0, 2, 4)) + (255,)


class Canvas:
    def __init__(self, size):
        self.size = size
        self.factor = size / BASE
        self.pixels = bytearray(size * size * 4)
        start = color('#63331d')
        end = color('#d77a35')
        for y in range(size):
            for x in range(size):
                ratio = (x + y) / (2 * (size - 1))
                rgb = tuple(round(start[channel] * (1 - ratio) + end[channel] * ratio) for channel in range(3))
                offset = (y * size + x) * 4
                self.pixels[offset:offset + 4] = bytes((*rgb, 255))

    def blend(self, x, y, shade):
        if x < 0 or y < 0 or x >= self.size or y >= self.size:
            return
        offset = (y * self.size + x) * 4
        alpha = shade[3] / 255
        for channel in range(3):
            self.pixels[offset + channel] = round(self.pixels[offset + channel] * (1 - alpha) + shade[channel] * alpha)
        self.pixels[offset + 3] = 255

    def ellipse(self, cx, cy, rx, ry, shade, angle=0):
        cx *= self.factor
        cy *= self.factor
        rx *= self.factor
        ry *= self.factor
        radians = math.radians(angle)
        cosine = math.cos(radians)
        sine = math.sin(radians)
        extent = max(rx, ry) + 2
        for y in range(max(0, int(cy - extent)), min(self.size, int(cy + extent) + 1)):
            for x in range(max(0, int(cx - extent)), min(self.size, int(cx + extent) + 1)):
                dx = x - cx
                dy = y - cy
                rotated_x = dx * cosine + dy * sine
                rotated_y = -dx * sine + dy * cosine
                if (rotated_x / rx) ** 2 + (rotated_y / ry) ** 2 <= 1:
                    self.blend(x, y, shade)

    def circle(self, cx, cy, radius, shade, alpha=255):
        self.ellipse(cx, cy, radius, radius, (*shade[:3], alpha))

    def polygon(self, points, shade):
        scaled = [(x * self.factor, y * self.factor) for x, y in points]
        minimum_x = max(0, int(min(point[0] for point in scaled)))
        maximum_x = min(self.size - 1, int(max(point[0] for point in scaled)) + 1)
        minimum_y = max(0, int(min(point[1] for point in scaled)))
        maximum_y = min(self.size - 1, int(max(point[1] for point in scaled)) + 1)
        for y in range(minimum_y, maximum_y + 1):
            for x in range(minimum_x, maximum_x + 1):
                inside = False
                previous = scaled[-1]
                for current in scaled:
                    x1, y1 = previous
                    x2, y2 = current
                    if (y1 > y) != (y2 > y):
                        crossing = (x2 - x1) * (y - y1) / (y2 - y1) + x1
                        if x < crossing:
                            inside = not inside
                    previous = current
                if inside:
                    self.blend(x, y, shade)

    def line(self, x1, y1, x2, y2, width, shade):
        x1 *= self.factor
        y1 *= self.factor
        x2 *= self.factor
        y2 *= self.factor
        width *= self.factor
        minimum_x = max(0, int(min(x1, x2) - width))
        maximum_x = min(self.size - 1, int(max(x1, x2) + width) + 1)
        minimum_y = max(0, int(min(y1, y2) - width))
        maximum_y = min(self.size - 1, int(max(y1, y2) + width) + 1)
        length_squared = (x2 - x1) ** 2 + (y2 - y1) ** 2
        for y in range(minimum_y, maximum_y + 1):
            for x in range(minimum_x, maximum_x + 1):
                ratio = max(0, min(1, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / length_squared))
                distance = math.hypot(x - (x1 + ratio * (x2 - x1)), y - (y1 + ratio * (y2 - y1)))
                if distance <= width / 2:
                    self.blend(x, y, shade)

    def draw_hen(self):
        self.circle(256, 256, 218, color('#ef9a51'), 46)
        self.ellipse(387, 397, 45, 58, color('#fff4e2'))
        self.polygon([(145, 278), (76, 142), (88, 154), (188, 254)], color('#a96f42'))
        self.polygon([(145, 302), (33, 208), (48, 214), (170, 278)], color('#c58a52'))
        self.polygon([(151, 325), (21, 290), (40, 292), (161, 307)], color('#8a5a33'))
        self.ellipse(239, 303, 137, 108, color('#8a5a33'))
        self.circle(334, 205, 73, color('#8a5a33'))
        self.ellipse(224, 319, 79, 59, color('#a96f42'), -18)
        self.line(177, 323, 278, 336, 10, (*color('#70401f')[:3], 140))
        self.line(185, 345, 268, 354, 10, (*color('#70401f')[:3], 140))
        self.circle(309, 139, 25, color('#d94a32'))
        self.circle(340, 126, 28, color('#d94a32'))
        self.circle(372, 143, 23, color('#d94a32'))
        self.polygon([(390, 207), (460, 236), (390, 261)], color('#f6c453'))
        self.ellipse(386, 271, 22, 31, color('#d94a32'))
        self.circle(354, 190, 12, color('#3d2b20'))
        self.circle(358, 186, 4, color('#ffffff'))
        self.line(245, 390, 235, 445, 14, color('#5b3825'))
        self.line(320, 390, 332, 445, 14, color('#5b3825'))
        self.line(235, 445, 210, 459, 12, color('#5b3825'))
        self.line(235, 445, 257, 461, 12, color('#5b3825'))
        self.line(332, 445, 309, 461, 12, color('#5b3825'))
        self.line(332, 445, 357, 457, 12, color('#5b3825'))

    def resize(self, target):
        result = bytearray(target * target * 4)
        factor = self.size // target
        for y in range(target):
            for x in range(target):
                totals = [0, 0, 0, 0]
                for source_y in range(y * factor, (y + 1) * factor):
                    for source_x in range(x * factor, (x + 1) * factor):
                        offset = (source_y * self.size + source_x) * 4
                        for channel in range(4):
                            totals[channel] += self.pixels[offset + channel]
                offset = (y * target + x) * 4
                count = factor * factor
                result[offset:offset + 4] = bytes(round(total / count) for total in totals)
        return result


def chunk(kind, data):
    return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data) & 0xffffffff)


def write_png(path, pixels, size):
    header = struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0)
    rows = b''.join(b'\x00' + bytes(pixels[y * size * 4:(y + 1) * size * 4]) for y in range(size))
    content = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', header) + chunk(b'IDAT', zlib.compress(rows, 9)) + chunk(b'IEND', b'')
    path.write_bytes(content)


def main():
    root = Path(__file__).resolve().parents[1]
    for size in (192, 512):
        canvas = Canvas(size * SCALE)
        canvas.draw_hen()
        write_png(root / 'icons' / f'icon-{size}.png', canvas.resize(size), size)


if __name__ == '__main__':
    main()
