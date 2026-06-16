#!/bin/bash
# Exit immediately if a command exits with a non-zero status
set -e

echo "Installing Flutter..."
git clone https://github.com/flutter/flutter.git -b stable
export PATH="$PATH:`pwd`/flutter/bin"

echo "Generating Flutter Web files..."
flutter create .

echo "Building for Web..."
flutter build web --release

echo "Build complete."
