from PIL import Image, ImageDraw

def raster(paths, line):
    canvas = Image.new('L', (300, 300))
    pen = ImageDraw.Draw(canvas)
    for px, py in paths:
        pts = [(x+22, y+22) for x, y in zip(px, py)]
        if len(pts) == 1:
            pen.ellipse((pts[0][0]-3, pts[0][1]-3, pts[0][0]+3, pts[0][1]+3), 255)
        else:
            pen.line(pts, 255, width=line, joint='curve')
    return canvas
