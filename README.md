# DocScan - Document Scanner

A lightweight, privacy-focused document scanner web app that runs entirely in your browser.

## Features

- 📸 **Automatic Document Detection** - Detects documents/pages using classical computer vision
- 🔲 **Boundary Drawing** - Automatically draws frames around detected documents
- 🛡️ **100% On-Device** - No AI, no cloud, no external APIs
- 📱 **Cross-Platform** - Works on iOS, Android, and desktop browsers
- 🌓 **Adaptive** - Handles different lighting conditions
- 📚 **Multi-Document** - Detects multiple documents in one image
- 📖 **Spread Detection** - Recognizes two-page spreads
- ⚡ **Fast & Lightweight** - Pure JavaScript, no heavy dependencies

## How It Works

DocScan uses classical computer vision techniques:

1. **Edge Detection** - Canny edge detection with adaptive thresholding
2. **Contour Finding** - Moore-neighbor tracing algorithm
3. **Quadrilateral Detection** - Convex hull + Douglas-Peucker simplification
4. **Perspective Correction** - Homography matrix transformation

## Tech Stack

- **React 18** - UI framework
- **TypeScript** - Type safety
- **Vite** - Build tool
- **Tailwind CSS** - Styling
- **Canvas API** - Image processing

## Getting Started

### Development

```bash
# Install dependencies
npm install

# Start dev server
npm run dev

# Build for production
npm run build
```

### Deployment on Lovable.dev

1. Push the code to your GitHub repository
2. Connect your repository to Lovable.dev
3. Deploy!

## Usage

1. **Upload or Capture** - Take a photo or upload an image
2. **Auto Detection** - The app automatically detects documents
3. **Adjust Corners** - Drag corner handles to fine-tune selection
4. **Crop & Save** - Extract the document with perspective correction
5. **Download/Share** - Save or share your scanned documents

## Browser Support

- Chrome 80+
- Safari 14+
- Firefox 75+
- Edge 80+

## Privacy

All image processing happens locally in your browser. No images are ever uploaded to any server. The app works offline after the initial load.

## License

MIT
