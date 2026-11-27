# vibeCodingProject1

## 环境要求

| 组件 | 版本 | 说明 |
| --- | --- | --- |
| JDK | 17 | 后端 |
| Maven | 3.8+ | 或使用项目自带 wrapper |
| Node.js | 18+ | 前端构建 |
| Nacos | 2.x | 配置中心 / 注册中心（本地开发） |
| Redis | 6.x+ | 本地缓存 |

## 目录结构

```
.
├── README.md
└── .gitignore
```

## 本地开发

> 项目代码尚未提交，后续补充具体启动步骤。

## 分支约定

- `main`：可发布主干，禁止直接提交
- `feature/*`：功能开发分支
- `fix/*`：缺陷修复分支

提交信息建议遵循 Conventional Commits：

```
feat: 新增用户登录接口
fix: 修复 Redis 连接超时
docs: 更新部署说明
```
