# 茶叶网站

在 `D:\dm\chaye` 打开 PowerShell，运行：

```powershell
npm start
```

看到 `Local: http://127.0.0.1:4173` 后，在浏览器访问该地址。无需先运行 `npm install`。

重复运行时，如果同一网站已经启动，会直接显示现有网址并正常退出，不会报端口冲突。若端口被其他程序占用，会自动尝试后续端口；请以终端实际显示的 `Local:` 网址为准。

浏览期间请保持启动命令所在终端运行。按 `Ctrl+C` 停止服务后，本地网址将无法访问；再次运行 `npm start` 即可恢复。

`npm run dev` 同样可以启动。根目录命令会自动转到 `tea-atlas` 子目录执行。

网站源码及详细说明位于 [tea-atlas/README.md](tea-atlas/README.md)。
