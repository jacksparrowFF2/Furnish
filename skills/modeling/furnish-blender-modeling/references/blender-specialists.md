# 六项 Blender 专项检查

固定型号按当前阶段选用。定制柜体仍从参数构造器生成，检查只针对导出的副本。先读取对应技能的 SKILL.md。已核对 [EL4CTEO/blender-skills v2.1.2](https://github.com/EL4CTEO/blender-skills/releases/tag/v2.1.2)，第三方工具独立安装，项目不联网下载。工具缺失或版本不匹配时记录未执行项，继续 Furnish 原流程。

## 准备与隔离

使用项目登记的源工程和对应 GLB，记录版本、哈希、单位和具名网格。只在隔离后台进程读取已保存源文件，禁用自动执行，所有输出写到本次 verification.noindex 子目录。勿覆盖源文件，勿重置活动窗口。在本机 Codex 安装目录可按下例发现工具，其他安装位置替换路径。BLENDER_EXE 应指向 Furnish 已选定的同一程序。

```sh
runner="${CODEX_HOME:-$HOME/.codex}/skills/blender-core/scripts/run_in_blender.py"
python3 "$runner" --list
python3 "$runner" --tool qa_check -- --help
```

## 试作与复核

1. **blender-camera-framing**。先按参考图匹配透视。用 camera_frame 的 vertices 模式核对基线、候选及实际开合端态的裁切与留白。对照固定镜头、分辨率和姿态，禁止逐版自动重构图。自动构图只用于补充棚拍。
2. **blender-hardsurface-modeling**。先检查现有倒角和法线。仅对影响轮廓或高光的具名硬表面试用 apply_stack，按实体尺寸决定宽度。保留原版 A 和仅改几何的 G，核对三角面、边界、开口、父级、轴心及稳定身份。避免重复倒角、合并活动件或改变光学薄壳。
3. **blender-asset-qa**。在 A、G 和材质候选 B 上对整件运行 qa_check，记录 profile、eps、tol、跳过项和对象。无贴图产品可关闭 UV 检查。分别复核退化面、同向重叠面、内部接触与悬空件。米制默认 eps 1 mm 可能覆盖标贴间隙，保留原报告并用更小容差复测。结合局部剖面、实际深度与开合状态判读，禁止按告警自动删面或焊接。
4. **blender-pbr-materials**。在 G 上单独试做 B。用 build_pbr_material 按物理分区建候选材质，记录基色空间、金属度、粗糙度和涂层变化。保留部件材质槽和项目白名单，禁止将预设当作实测参数。未支持的节点和贴图仅供精修工程。
5. **blender-lighting-lookdev**。用 turntable 的 studio 灯组建立共用环境，再恢复匹配镜头。保持曝光、色彩管理、采样和灯位一致，实际查看 A/G/B 和关键局部。分别记录几何、材质的可见收益及代价。无明显收益时保留原版。
6. **blender-export-pipelines**。对每个实际交付 GLB 单开后台进程，用 check_export 的 source-objects 对照相应源部件，按型号设置容差。此工具会清空该进程场景。记录尺寸、材质、网格和姿态差异。未经导出的候选不可引用基线回读结果。

继续执行项目独立发布及生产验证，检查离线资产、实体、开合扫掠、吸附、测距、碰撞和下载工程回读。将专项结果写入本次视觉复核记录，分别给出视觉、空间与生产传递结论。专项告警须解释或标为待复核，不能替代或放宽项目验收。
