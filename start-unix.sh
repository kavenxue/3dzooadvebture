#!/bin/bash
# 3D 动物园大冒险 - Mac/Linux 启动脚本

echo ""
echo "========================================"
echo "  🦁 3D 动物园大冒险 - 本地服务器启动"
echo "========================================"
echo ""

PORT=8080
URL="http://localhost:$PORT"

# 打开浏览器的函数（跨平台兼容）
open_browser() {
    sleep 1
    if [[ "$OSTYPE" == "darwin"* ]]; then
        open "$URL" 2>/dev/null
    elif [[ "$OSTYPE" == "linux-gnu"* ]]; then
        xdg-open "$URL" 2>/dev/null || sensible-browser "$URL" 2>/dev/null
    fi
}

# 切换到脚本所在目录
cd "$(dirname "$0")"

# 优先 Python 3
if command -v python3 &> /dev/null; then
    echo "✅ 检测到 Python 3，正在启动服务器..."
    echo ""
    echo "🌐 请访问: $URL"
    echo "⚠️  按 Ctrl+C 停止服务器"
    echo "========================================"
    echo ""
    open_browser &
    python3 -m http.server $PORT
    exit 0
fi

# 尝试 Python 2
if command -v python &> /dev/null; then
    PYTHON_VER=$(python --version 2>&1 | grep -oP '\d+' | head -1)
    echo "✅ 检测到 Python $PYTHON_VER，正在启动服务器..."
    echo ""
    echo "🌐 请访问: $URL"
    echo ""
    open_browser &
    if [ "$PYTHON_VER" == "3" ]; then
        python -m http.server $PORT
    else
        python -m SimpleHTTPServer $PORT
    fi
    exit 0
fi

# 尝试 Node.js
if command -v npx &> /dev/null; then
    echo "✅ 检测到 Node.js，使用 npx serve 启动..."
    echo ""
    echo "🌐 请访问: $URL"
    echo ""
    open_browser &
    npx serve -p $PORT
    exit 0
fi

# 尝试 PHP
if command -v php &> /dev/null; then
    echo "✅ 检测到 PHP，启动内置服务器..."
    echo ""
    echo "🌐 请访问: $URL"
    echo ""
    open_browser &
    php -S localhost:$PORT
    exit 0
fi

echo "❌ 未检测到可用的服务器运行环境"
echo ""
echo "请先安装以下任一软件："
echo "  • Python:  https://www.python.org/downloads/"
echo "  • Node.js: https://nodejs.org/"
echo "  • PHP:     https://www.php.net/downloads"
echo ""
echo "Mac 用户可通过 Homebrew 安装:"
echo "  brew install python3"
echo ""
echo "Linux 用户可通过包管理器安装:"
echo "  sudo apt install python3        # Debian/Ubuntu"
echo "  sudo yum install python3        # CentOS/RHEL"
echo ""
exit 1
