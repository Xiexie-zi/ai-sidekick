import { Tray, Menu, nativeImage, BrowserWindow, app } from 'electron'
import path from 'path'

let tray: Tray | null = null

export function createTray(mainWindow: BrowserWindow): Tray {
  // 创建 16x16 托盘图标（用简单的 DataURL）
  const iconPath = path.join(__dirname, '..', 'resources', 'tray-icon.png')
  let icon: Electron.NativeImage

  try {
    icon = nativeImage.createFromPath(iconPath)
    if (icon.isEmpty()) throw new Error('Icon not found')
  } catch {
    // 创建一个简单的 16x16 图标作为后备
    icon = nativeImage.createEmpty()
    // 使用 resize 创建一个有效的占位图标
    const size = 16
    const buffer = Buffer.alloc(size * size * 4)
    for (let i = 0; i < buffer.length; i += 4) {
      buffer[i] = 0x4a     // R
      buffer[i + 1] = 0x9e   // G
      buffer[i + 2] = 0xff   // B
      buffer[i + 3] = 0xff   // A
    }
    icon = nativeImage.createFromBuffer(buffer, { width: size, height: size })
    icon = icon.resize({ width: 16, height: 16 })
  }

  tray = new Tray(icon)
  tray.setToolTip('AI Sidekick')

  const contextMenu = Menu.buildFromTemplate([
    {
      label: '显示/隐藏侧边栏',
      click: () => {
        if (mainWindow.isVisible()) {
          mainWindow.hide()
        } else {
          mainWindow.show()
          mainWindow.focus()
        }
      },
    },
    {
      label: '始终置顶',
      type: 'checkbox',
      checked: false,
      click: (menuItem) => {
        mainWindow.setAlwaysOnTop(menuItem.checked)
      },
    },
    { type: 'separator' },
    {
      label: '退出',
      click: () => {
        app.quit()
      },
    },
  ])

  tray.setContextMenu(contextMenu)

  tray.on('click', () => {
    if (mainWindow.isVisible()) {
      mainWindow.hide()
    } else {
      mainWindow.show()
      mainWindow.focus()
    }
  })

  return tray
}

export function destroyTray(): void {
  if (tray) {
    tray.destroy()
    tray = null
  }
}
