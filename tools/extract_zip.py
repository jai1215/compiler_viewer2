import zipfile, sys
with zipfile.ZipFile('samples/resnet50/resnet50.tflite') as z:
    print(z.namelist())
    z.extractall('samples/resnet50/extracted/')
