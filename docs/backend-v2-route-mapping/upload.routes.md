# upload.routes.js V2 迁移映射

| 前端接口 | 旧 payload 字段 | 对应 SQLite 表/JSON 路径 | 新 MySQL 表设计 | 备注 |
| --- | --- | --- | --- | --- |
| `POST /api/admin/uploads/image` | `file` | `public/uploads/images/YYYYMMDD/*` | 文件仍落 `backend-V2/public/uploads/images/YYYYMMDD/*` | 文件不进数据库 |
| `POST /api/admin/uploads/image` | `key` | 无统一表 | `upload_file_info.file_key` | 新增文件索引表 |
| `POST /api/admin/uploads/image` | `relativeUrl` | 文件路径字符串 | `upload_file_info.relative_url` | 相对路径 |
| `POST /api/admin/uploads/image` | `url` | `MALL_ASSET_BASE_URL + relativeUrl` | `upload_file_info.public_url` | 返回公网 URL |
| `POST /api/admin/uploads/image` | `size` | multipart file size | `upload_file_info.size_bytes` | 直接映射 |
| `POST /api/admin/uploads/image` | `mime` | multipart content-type | `upload_file_info.mime_type` | 直接映射 |
| `POST /api/admin/uploads/image` | `operator` | `x-admin-token` session | `upload_file_info.uploader` | 记录后台账号 |
| `POST /api/admin/uploads/image` | `useCase` | 固定后台图片 | `upload_file_info.use_case='admin_image'` | 用途分类 |
| `POST /api/uploads/avatar` | `file` | `public/uploads/images/YYYYMMDD/*` | 文件仍落 `backend-V2/public/uploads/images/YYYYMMDD/*` | 用户头像同一存储目录 |
| `POST /api/uploads/avatar` | `key` | 无统一表 | `upload_file_info.file_key` | 新增文件索引表 |
| `POST /api/uploads/avatar` | `relativeUrl` | 文件路径字符串 | `upload_file_info.relative_url` | 相对路径 |
| `POST /api/uploads/avatar` | `url` | `MALL_ASSET_BASE_URL + relativeUrl` | `upload_file_info.public_url` | 返回公网 URL |
| `POST /api/uploads/avatar` | `openid` | `x-openid` header | `upload_file_info.uploader` | 记录用户标识 |
| `POST /api/uploads/avatar` | `useCase` | 固定用户头像 | `upload_file_info.use_case='avatar'` | 用途分类 |

