# 预置照片目录

把想随网页一起部署的照片放在这个目录里，例如：

```text
public/photos/1.jpg
public/photos/2.jpg
public/photos/3.jpg
```

然后打开 `src/config.js`，修改 `PRESET_PHOTOS`：

```js
export const PRESET_PHOTOS = [
  'photos/1.jpg',
  'photos/2.jpg',
  'photos/3.jpg',
];
```

注意事项：

- 使用相对路径，不要以 `/` 开头，这样部署到 `https://<user>.github.io/<repo>/` 子路径时也能正常显示。
- 建议使用 4:5 的竖图（例如 1200 × 1500），页面会自动裁切。
- 不要提交过多超大原图；单张控制在 1MB 以内，构建后的网页会更轻。
- 页面里通过「添加照片」上传的照片只保存在当前设备的浏览器（IndexedDB）里，不会进入这个目录，也不会被上传。
