# 学校版纹理原料

本目录随源码保留。它是输入，不能用 public/textures 里的缩小成品覆盖。原版 39 份，合计 27,020,236 字节。每个文件的相对位置、Poly Haven 资产 ID、1K 原件链接、字节数、发布方 MD5 和本地 SHA-256 见 [sources.json](sources.json)。原料版本以实际内容为准。[Poly Haven 资产许可](https://polyhaven.com/license)为 [CC0 1.0](../stylized_cc0/CC0-1.0.txt)，可复制、修改和再分发。网站图片、作者头像和标识不在本清单中。

- 在根目录运行 `node scripts/fetch-assets.mjs --verify` 可离线核对原版。去掉参数只会从固定网址补回缺件，再运行转码。发现现有文件不同会停止，不覆盖编辑成果。
- 正常构建只读本地原料。Blender 4.2.9 自带 NumPy。单独加工可运行 `.tools/blender/blender.exe -b --factory-startup --python-exit-code 1 --python scripts/process_textures.py -- --only pbr/bark`。去掉末尾的 `-- --only pbr/bark` 生成全部 12 组。使用其他素材时重新核来源、许可和原料索引。
- 每个 pbr 子目录生成 public/textures/pbr 同名槽内的三个 512×512 WebP。diff.jpg 以 sRGB 读取，按 grade_slot_diffuse 调色后用 Standard、质量 80 输出 diff.webp。nor_gl.jpg 按非颜色数据读，Raw、质量 84。ao.jpg 与 rough.jpg 各取红通道装入 orm.webp 的红、绿，蓝设为 0.04，Raw、质量 78。保留模型内独立遮蔽的材质优先使用其第二套 UV。均衡档启用细节时再读法线与粗糙度。
- hdri 三个原件在 public/textures/hdri 保留文件名，按非颜色数据读，缩为 512×256，以 Raw 输出 Radiance HDR，由 scene/environment.js 按时段加载。
- 银杏叶仅由 scripts/blender_ginkgo.py 直接渲染到 public/textures/custom/ginkgo_frond.webp，512×512，透明通道、Standard、曝光 −0.35、质量 84。建筑与道具的遮蔽图按 scripts/blender_bake_arch.py 的 BAKE_LIST 从对应 forma 源重烘焙，角色图集与遮蔽另见[人物说明](../stylized_cc0/README.md)。无需 custom_raw、glb_raw 或 ao_webp 中任何旧文件。
