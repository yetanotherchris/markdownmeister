class Markdownmeister < Formula
  desc "A WYSIWYG markdown editor for Windows, macOS, and Linux, built with Electron and Milkdown."
  homepage "https://github.com/yetanotherchris/markdownmeister"
  version "1.9.1"
  license "MIT"

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/yetanotherchris/markdownmeister/releases/download/v1.9.1/markdownmeister-1.9.1-macos-arm64.zip"
      sha256 "d1f2b2d73c07cfe9e0978a71c9f94b79ddc3674b53775af45e8716f425f2ba03"
    else
      url "https://github.com/yetanotherchris/markdownmeister/releases/download/v1.9.1/markdownmeister-1.9.1-macos-x64.zip"
      sha256 "5410b600d293b195f6fc7cb9329c181e547d7e868d43c3bae5c9b7d94f0adc3d"
    end
  end

  on_linux do
    if Hardware::CPU.arm?
      odie "MarkdownMeister does not provide a Linux arm64 build"
    else
      url "https://github.com/yetanotherchris/markdownmeister/releases/download/v1.9.1/markdownmeister-1.9.1-linux-x64.AppImage"
      sha256 "bc39af667355e51f2633f4f4e809c5c1b4e0ce626368386a42210cf461856eef"
    end
  end

  def install
    if OS.mac?
      prefix.install "markdownmeister.app" => "MarkdownMeister.app"
    else
      bin.install "markdownmeister-1.9.1-linux-x64.AppImage" => "markdownmeister"
    end
  end

  test do
    if OS.mac?
      assert_predicate prefix/"MarkdownMeister.app", :exist?
    else
      assert_predicate bin/"markdownmeister", :exist?
    end
  end
end
