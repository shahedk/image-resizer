# Image Resizer

A micro-service to resize images. It provides an http end-point that takes the original image url, desired height, width & output image format as parameters and returns the resized image in response.

#### Usage:

```
docker pull shahedk/image-resizer:latest

docker run  -p 8080:80 shahedk/image-resizer:latest
```
The above script will start the container at http://localhost:8080

#### Resize images from url
Specify the image url and desired settings in the parameters. The response will contain the output image:

```
http://localhost:8080/resize?url={imageurl}&h={height}&w={width}&f={format}
```

#### Available parameters
* `url` `(string: required)`
* `h` or `height` `(int: 1 to 5000, default 150)`
* `w` or `width` `(int: 1 to 5000, default 200)`
* `f` or `format` `(possible values: png | jpg | tiff | webp)`
* `fit` `(possible values, default contain)`
  * `contain`: fit the whole image, padding the rest with the background colour
  * `cover`: fill the whole size, cropping what doesn't fit
  * `fill`: stretch to the exact size
  * `inside`: keep the proportions, as large as possible within the size
  * `outside`: keep the proportions, as small as possible while covering the size. Refused if a side would exceed 5000 pixels

Images can be up to 25 MB and must be on a public host. The service works on a few images at a time and responds with status 503 when too many requests are waiting. Images are cached for up to 5 hours, and the oldest are removed when the cache exceeds 1 GB.

These limits, and `AllowPrivateHosts` for fetching from an internal network, are set in `config.json`.

For example, the http request to resize an image from "https://example.com/photo.jpg" into 100x100 pixel image of PNG format would look like this:

```
http://localhost:8080/resize?w=100&h=100&url=https%3A//example.com/photo.jpg&f=png
```

The service uses the sharp image resizer libarary and supported output image formats are: PNG, JPEG, TIFF and WebP

#### Development
Requires Node 22 or later. Docker and CI use Node 24.

```
npm ci
npm test
PORT=8080 npm start
```
