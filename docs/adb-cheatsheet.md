# ADB 命令速查表

Android Debug Bridge (adb) 常用命令速查，整理自 <https://www.pwny.cc/so/android/adb>。

> 说明：`adb shell` 会进入设备的「后台终端」，可像在设备上一样执行命令；`exit` 退出。
> 本表已修正原页面的个别拼写笔误（如 `iphonesybinfo` → `iphonesubinfo`）。

---

## 基础 (ADB Basics)

| 命令 | 说明 |
|------|------|
| `adb devices` | 列出已连接设备 |
| `adb devices -l` | 按 product/model 列出设备详情 |
| `adb root` | 以 root 权限重启 adbd |
| `adb start-server` | 启动 adb server |
| `adb kill-server` | 关闭 adb server |
| `adb reboot` | 重启设备 |
| `adb shell` | 进入后台终端 |
| `exit` | 退出后台终端 |
| `adb help` | 列出所有命令 |
| `adb -s <deviceName> <command>` | 将命令定向到指定设备 |
| `adb -d <command>` | 仅对已连接的 USB 设备执行 |
| `adb -e <command>` | 仅对已连接的模拟器执行 |

## 应用安装 (Package Installation)

| 命令 | 说明 |
|------|------|
| `adb install <apk>` | 安装应用 |
| `adb install <path>` | 从设备路径安装应用 |
| `adb install -r <path>` | 覆盖安装（保留数据） |
| `adb install-multiple <apk> config.*` | 安装 xapk（分包） |
| `adb uninstall <name>` | 卸载应用 |

## 路径 / 目录 (Paths)

| 命令 | 说明 |
|------|------|
| `adb shell ls` | 列出目录内容 |
| `adb shell ls -s` | 显示每个文件的大小 |
| `adb shell ls -R` | 递归列出子目录 |

## 文件操作 (File Operations)

| 命令 | 说明 |
|------|------|
| `adb push <local> <remote>` | 将文件/目录拷贝到设备 |
| `adb pull <remote> <local>` | 从设备拷贝文件/目录到本机 |
| `run-as <package> cat <file>` | 访问指定包的私有文件 |

## 设备信息 (Phone Info)

| 命令 | 说明 |
|------|------|
| `adb get-state` | 打印设备状态 |
| `adb get-serialno` | 获取序列号 |
| `adb shell dumpsys iphonesubinfo` | 获取 IMEI |
| `adb shell netstat` | 列出 TCP 连接 |
| `adb shell pwd` | 打印当前工作目录 |
| `adb shell dumpsys battery` | 电池状态 |
| `adb shell pm list features` | 列出设备特性 |
| `adb shell service list` | 列出所有服务 |
| `adb shell dumpsys activity <package>/<activity>` | 查看 Activity 信息 |
| `adb shell ps` | 打印进程状态 |
| `adb shell wm size` | 显示当前屏幕分辨率 |
| `adb shell getprop ro.product.cpu.abi` | 打印 CPU 架构 |
| `adb shell dumpsys window windows \| grep -E 'mCurrentFocus\|mFocusedApp'` | 打印当前 App 打开的 Activity |

## 应用信息 (Package Info)

| 命令 | 说明 |
|------|------|
| `adb shell pm list packages` | 列出所有包名 |
| `adb shell pm list packages -r` | 列出包名 + apk 路径 |
| `adb shell pm list packages -3` | 列出第三方包名 |
| `adb shell pm list packages -s` | 仅列出系统包 |
| `adb shell pm list packages -u` | 列出包名（含已卸载） |
| `adb shell dumpsys package packages` | 列出所有应用信息 |
| `adb shell dumpsys package <name>` | 列出单个包的信息 |
| `adb shell pm path <package>` | apk 文件路径 |

## 修改设置 (Configure Settings)

| 命令 | 说明 |
|------|------|
| `adb shell dumpsys battery set level <n>` | 设置电量（0–100） |
| `adb shell dumpsys battery set status <n>` | 设置状态（unknown/charging/discharging/not charging/full） |
| `adb shell dumpsys battery reset` | 重置电池状态 |
| `adb shell dumpsys battery set usb <n>` | 设置 USB 连接状态（ON/OFF） |
| `adb shell wm size WxH` | 设置分辨率为 WxH |

## 设备操作 (Device Related)

| 命令 | 说明 |
|------|------|
| `adb reboot-recovery` | 重启进入 recovery 模式 |
| `adb reboot fastboot` | 重启进入 fastboot 模式 |
| `adb shell screencap -p "/path/to/screenshot.png"` | 截屏 |
| `adb shell screenrecord "/path/to/record.mp4"` | 录屏 |
| `adb backup -apk -all -f backup.ab` | 备份设置和应用 |
| `adb backup -apk -shared -all -f backup.ab` | 备份设置、应用和共享存储 |
| `adb backup -apk -nosystem -all -f backup.ab` | 仅备份非系统应用 |
| `adb restore backup.ab` | 恢复备份 |
| `adb shell am start\|startservice\|broadcast <INTENT> [<COMPONENT>]` | 启动 Activity / 服务 / 广播 intent |
| `adb shell am start com.example.app/.SecretActivity` | 启动指定 Activity |
| `adb shell am start -a android.intent.action.VIEW -d <URL>` | 打开 URL |
| `adb shell am start -t image/* -a android.intent.action.VIEW` | 打开相册 |

## 日志 (Logs)

| 命令 | 说明 |
|------|------|
| `adb logcat [options] [filter]` | 查看设备日志 |
| `adb bugreport` | 打印 bug report |

## 权限 (Permissions)

| 命令 | 说明 |
|------|------|
| `adb shell pm list permission-groups` | 列出权限组定义 |
| `adb shell pm list permissions -g -r` | 列出权限详情 |

---

_来源：<https://www.pwny.cc/so/android/adb>_
