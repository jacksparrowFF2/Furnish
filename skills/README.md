# Furnish 技能

| 分类 | 技能 | 适用工作 |
| --- | --- | --- |
| 方案操作 `operations/` | [furnish-operation](operations/furnish-operation/SKILL.md) | 读取、比较和编辑装修方案，核对空间、采购、保存与交付 |
| 方案操作 `operations/` | [furnish-network](operations/furnish-network/SKILL.md) | 家庭网络拓扑、移位后自动重布已有网线、跳线与线长核对 |
| 家具与设备建模 `modeling/` | [furnish-modeling](modeling/furnish-modeling/SKILL.md) | 家具、家电和安装设备的尺寸与外观、参数化构造及 Furnish 集成 |
| 家具与设备建模 `modeling/` | [furnish-blender-modeling](modeling/furnish-blender-modeling/SKILL.md) | 使用 Codex Blender 插件量测参考、制作模型并验证生产发布 |
| Blender 场景与渲染 `rendering/` | [furnish-blender](rendering/furnish-blender/SKILL.md) | 同步 Furnish 场景，复用精修工程的材质、布光和机位，进行室内渲染 |

每项技能的 `SKILL.md` 是入口。引用资料、辅助脚本和 Codex 界面元数据放在该技能自己的目录中。安装独立技能时，复制整个技能目录到 Codex 的技能目录，保持原有技能名。

`furnish-blender-modeling` 在此处维护源文件。Furnish × Blender 插件同时携带 [安装用副本](../plugins/furnish-blender/skills/furnish-blender-modeling/SKILL.md)，以便单独安装插件时加载技能。修改源文件后同步整个技能目录，包括许可和参考资料，并运行 `npm run test:codex-blender` 核对打包内容。
