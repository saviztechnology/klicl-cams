from PIL import Image

input_file = "public/klicl-logo.png"
output_file = "public/klicl-logo-transparent.png"

img = Image.open(input_file).convert("RGBA")
pixels = img.load()

width, height = img.size
background = pixels[0, 0]
threshold = 35

for y in range(height):
    for x in range(width):
        r, g, b, a = pixels[x, y]

        distance = (
            (r - background[0]) ** 2 +
            (g - background[1]) ** 2 +
            (b - background[2]) ** 2
        ) ** 0.5

        if distance < threshold:
            pixels[x, y] = (r, g, b, 0)

img.save(output_file, "PNG")

print("Background processing completed!")
print("Output:", output_file)
print("Image size:", img.size)
print("Mode:", img.mode)