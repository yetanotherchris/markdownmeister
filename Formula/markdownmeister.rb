class Markdownmeister < Formula
  desc "A WYSIWYG markdown editor for Windows, macOS, and Linux, built with Electron and Milkdown."
  homepage "https://github.com/yetanotherchris/markdownmeister"
  version "1.9.0"
  license "MIT"

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/yetanotherchris/markdownmeister/releases/download/v1.9.0/markdownmeister-1.9.0-macos-arm64.zip"
      sha256 "3987d66d983c277ea9b6f0306083933619f64bdec8a8a32c9ccdc5064d2038cb"
    else
      url "https://github.com/yetanotherchris/markdownmeister/releases/download/v1.9.0/markdownmeister-1.9.0-macos-x64.zip"
      sha256 "5583e28e95a6503c8ea560c5e9aa9cacb4c1f9749a9dd4bcec8a24e87eda5233"
    end
  end

  on_linux do
    if Hardware::CPU.arm?
      odie "MarkdownMeister does not provide a Linux arm64 build"
    else
      url "https://github.com/yetanotherchris/markdownmeister/releases/download/v1.9.0/markdownmeister-1.9.0-linux-x64.AppImage"
      sha256 "f223ace3638a0fd369f55374830acf78623db747d7d0953e685131611845a4ef"
    end
  end

  def install
    if OS.mac?
      prefix.install "markdownmeister.app" => "MarkdownMeister.app"
    else
      bin.install "markdownmeister-1.9.0-linux-x64.AppImage" => "markdownmeister"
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
