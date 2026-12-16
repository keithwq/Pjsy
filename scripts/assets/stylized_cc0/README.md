# 校园人物可编辑原料

随源码保留本页、animations.json、animations/ 中清单所列 15 份可编辑 GLB、CC0-1.0.txt、verify-animations.mjs 与上两级的 blender_characters.py、build-models.mjs、transcode_embedded_webp.py。离线制作使用本地动作，无需下载。此目录的旧 LICENSE.txt 混列多种素材，仅供历史查阅。不要把旧说明、sophia_base.glb、上一级的三份旧 JSON、旧缓存、旧图集或旧成品放入学校版。没有使用 modular_parts.glb。

## 人物和服装

项目脚本 campus_body、campus_head、paint_face 以截面、骨骼权重和绘图公式制作身体、头发、面部和图集。衣装和手持物由 build_role_garment_and_props 生成。银杏纹章是程序画的装饰。人物、人脸和徽记不代表真人或正式校徽。未导入 Sophia 的模型、图像、权重和骨架。项目自制部分随作者对作品的授权处理，未替作者指定开放许可。

## 骨架和动作

[Mesh2Motion 动作库](https://github.com/Mesh2Motion/mesh2motion-app/tree/342da14956893dab0d2a4687588c2ce09f423e01/static/assets/human/animations)由 Scott Petrovic 和贡献者维护。此处只用该版本的人形动作及其骨架。按[该版本的声明](https://github.com/Mesh2Motion/mesh2motion-app/blob/342da14956893dab0d2a4687588c2ce09f423e01/LICENSE-CC0.MD)适用 [CC0 1.0](CC0-1.0.txt)，可复制、改编和再分发。第三方人物变体单独标注，不能从动作许可推及它们。全文取自[原料仓](https://github.com/Mesh2Motion/mesh2motion-assets/blob/1be9d19022e1913e77369e0a2c824cece09b2861/LICENSE)。

[原料索引](animations.json)按同名文件列出固定上游路径、压缩原件 SHA-256、解压后 SHA-256 和长度。用项目锁定的 glTF Transform 4.5.1、meshoptimizer 1.3.0 解码 EXT_meshopt_compression，移除压缩扩展后直接写出。根目录运行 `node scripts/assets/stylized_cc0/verify-animations.mjs` 可重新在线比对。已有该版本的压缩原件时，在命令末尾加原件目录即可离线比对。修改过的动作会与原版不同，保留修改说明及新来源。

九个输出均在 public/models，前缀 char_，扩展名 .glb。学生组 modern_student_m、modern_student_f，教师组 modern_teacher_m、modern_teacher_f，家长组 modern_parent_m、modern_parent_f，另有 modern_guard、ming_student、ming_teacher。下表中女角为三个 _f，学生组仅指现代学生。每个角色均从 idle-a 取 66 关节休息骨架，按校服比例调整臂长和腿位，丢弃导入演示网格。

|动作文件名（省略 .glb）|成品片段和范围|
|---|---|
|idle-a|学生组 Idle，全部角色的骨架|
|idle-subtle|其余 Idle|
|walk-female|女角 Walk 和 UmbrellaWalk|
|walk-relaxed|现代男学生、男家长的 Walk 和 UmbrellaWalk|
|walk-formal|其余 Walk 和 UmbrellaWalk|
|idle-torch|所有 UmbrellaWalk 的右臂持物中间帧|
|jog|男角 Jog|
|run-female|女角 Jog|
|sitting-idle|所有 Sit 和 SitRaiseHand 的坐姿|
|help-one-arm|所有 RaiseHand 和 SitRaiseHand 的右臂|
|idle-talking|所有 Lecture 和男角 Talk|
|idle-listening|女角 Talk|
|bow|所有 Bow|
|greeting|所有 Wave|
|jumping-jacks|所有 Calisthenics|

根目录运行 `npm run build:models -- char_modern` 同时生成古今角色。Blender 4.2.9 导入单动作，去除缩放、末节与非骨盆平移，手指取中间姿态，按椅高修正坐姿，按鞋底校正地面。NLA 逐帧导出，不含表情目标。1024 方形颜色图、256 方形遮蔽烘焙、内嵌图转码及两档网格处理参数见脚本。最终随包清单和署名按交付版另核。
