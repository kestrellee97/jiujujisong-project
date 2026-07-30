import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { spawn } from "node:child_process";

const PORT = Number(process.env.ADMIN_MERCHANT_CONTRACT_PORT || 3131);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const DB_PATH = join(
  process.cwd(),
  "data",
  `admin-merchant-contract-${Date.now()}-${Math.floor(Math.random() * 10000)}.db`
);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function request(path, method = "GET", body, token = "") {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      "x-admin-token": token
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function must(path, method = "GET", body, token = "") {
  const out = await request(path, method, body, token);
  if (out.status < 200 || out.status >= 300) {
    throw new Error(`${method} ${path} -> ${out.status} ${JSON.stringify(out.data)}`);
  }
  return out.data;
}

async function uploadImage(token = "") {
  const form = new FormData();
  const content = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d
  ]);
  form.append("file", new Blob([content], { type: "image/png" }), "contract.png");
  const res = await fetch(`${BASE_URL}/api/admin/uploads/image`, {
    method: "POST",
    headers: { "x-admin-token": token },
    body: form
  });
  const data = await res.json().catch(() => ({}));
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`upload image -> ${res.status} ${JSON.stringify(data)}`);
  }
  return data;
}

async function waitForHealth(maxRetries = 80) {
  for (let i = 0; i < maxRetries; i += 1) {
    try {
      const out = await request("/health");
      if (out.status === 200 && out.data?.ok) return;
    } catch (_err) {
      // server may still be starting
    }
    await sleep(150);
  }
  throw new Error("waitForHealth timeout");
}

async function runContract() {
  const adminLogin = await must("/api/admin/auth/login", "POST", {
    username: "admin",
    password: "admin123456"
  });
  const adminToken = adminLogin.token;
  if (!adminToken || adminLogin.account?.role !== "admin") {
    throw new Error("admin login failed");
  }

  const warehouse = await must(
    "/api/admin/warehouses/upsert",
    "POST",
    {
      id: "wh-contract-001",
      name: "合同测试仓",
      city: "北京",
      lat: 39.9219,
      lng: 116.44355,
      serviceRadiusKm: 8,
      businessHours: "10:00-23:00",
      serviceAreaPolygon: ""
    },
    adminToken
  );
  if (warehouse.warehouse?.id !== "wh-contract-001") {
    throw new Error("warehouse upsert failed");
  }

  const account = await must(
    "/api/admin/accounts/upsert",
    "POST",
    {
      username: "merchant_contract",
      password: "merchant123",
      role: "merchant",
      displayName: "合同测试商家",
      warehouseIds: ["wh-contract-001"]
    },
    adminToken
  );
  if (account.account?.role !== "merchant") {
    throw new Error("merchant account upsert failed");
  }

  const merchantLogin = await must("/api/admin/auth/login", "POST", {
    username: "merchant_contract",
    password: "merchant123"
  });
  const merchantToken = merchantLogin.token;
  if (!merchantToken || merchantLogin.account?.warehouseIds?.[0] !== "wh-contract-001") {
    throw new Error("merchant login or warehouse grant failed");
  }

  const adminProductDetail = await must(
    "/api/admin/product-details/upsert",
    "POST",
    {
      warehouseId: "wh-contract-001",
      skuId: "admin-orphan-detail",
      shortTitle: "admin can maintain any sku detail",
      mainImage: "https://example.com/admin-orphan-detail.jpg",
      status: "ON"
    },
    adminToken
  );
  if (adminProductDetail.detail?.skuId !== "admin-orphan-detail") {
    throw new Error("admin should be able to maintain product detail without warehouse grant restriction");
  }
  await must(
    "/api/admin/product-details/delete",
    "POST",
    { warehouseId: "wh-contract-001", skuId: "admin-orphan-detail" },
    adminToken
  );

  const upload = await uploadImage(merchantToken);
  if (!upload.key || !upload.url || !upload.relativeUrl) {
    throw new Error(`image upload failed: ${JSON.stringify(upload)}`);
  }
  const uploadedFile = await fetch(upload.url);
  if (uploadedFile.status !== 200) {
    throw new Error(`uploaded file not served: ${uploadedFile.status} ${upload.url}`);
  }

  const merchantWarehouses = await must("/api/admin/warehouses", "GET", undefined, merchantToken);
  if (merchantWarehouses.warehouses?.length !== 1) {
    throw new Error(`merchant warehouse scope invalid: ${JSON.stringify(merchantWarehouses)}`);
  }

  const deleteAccount = await must(
    "/api/admin/accounts/upsert",
    "POST",
    {
      username: "merchant_delete_contract",
      password: "merchant123",
      role: "merchant",
      displayName: "合同删除测试商家",
      warehouseIds: ["wh-contract-001"]
    },
    adminToken
  );
  if (!deleteAccount.account?.accountId) {
    throw new Error("delete-account fixture upsert failed");
  }
  await must(
    "/api/admin/accounts/delete",
    "POST",
    { accountId: deleteAccount.account.accountId },
    adminToken
  );

  const goods = await must(
    "/api/admin/catalog/upsert",
    "POST",
    {
      warehouseId: "wh-contract-001",
      skuId: "sku-contract-001",
      merchantCode: "ERP-SKU-001",
      name: "后台上传测试商品",
      price: 99,
      stock: 20,
      abv: "4.5%",
      status: "ON"
    },
    merchantToken
  );
  if (goods.item?.skuId !== "sku-contract-001") {
    throw new Error("merchant catalog upsert failed");
  }
  if (goods.item?.merchantCode !== "ERP-SKU-001") {
    throw new Error("merchant catalog merchantCode failed");
  }

  const autoIdGoods = await must(
    "/api/admin/catalog/upsert",
    "POST",
    {
      warehouseId: "wh-contract-001",
      merchantCode: "ERP-AUTO-001",
      name: "auto id goods",
      price: 19,
      stock: 3,
      abv: "0%",
      status: "ON"
    },
    merchantToken
  );
  if (!autoIdGoods.item?.skuId || autoIdGoods.item.skuId.length < 32) {
    throw new Error(`auto generated skuId invalid: ${JSON.stringify(autoIdGoods.item)}`);
  }

  const productDetail = await must(
    "/api/admin/product-details/upsert",
    "POST",
    {
      warehouseId: "wh-contract-001",
      skuId: "sku-contract-001",
      merchantCode: "ERP-SKU-001",
      brand: "合同测试品牌",
      origin: "北京",
      shortTitle: "合同测试商品短标题",
      subtitle: "商品详情页图片字段验证",
      mainImage: "https://example.com/sku-contract-main.jpg",
      images: "https://example.com/sku-contract-main.jpg\nhttps://example.com/sku-contract-sub.jpg",
      detailImages: "https://example.com/sku-contract-detail-1.jpg\nhttps://example.com/sku-contract-detail-2.jpg",
      sellingPoints: "正品保障\n附近仓发货",
      serviceTags: "极速达\n可售后",
      guarantee: "合同测试保障说明",
      details: "合同测试详情第一行\n合同测试详情第二行",
      parameters: "规格:500ml*1\n酒精度:4.5%",
      status: "ON"
    },
    merchantToken
  );
  if (productDetail.detail?.payload?.mainImage !== "https://example.com/sku-contract-main.jpg") {
    throw new Error("product detail upsert did not persist main image");
  }
  if (productDetail.detail?.payload?.merchantCode !== "ERP-SKU-001") {
    throw new Error("product detail merchantCode failed");
  }

  const adminDetails = await must(
    "/api/admin/product-details?warehouseId=wh-contract-001",
    "GET",
    undefined,
    merchantToken
  );
  if (!adminDetails.details?.some((item) => item.skuId === "sku-contract-001")) {
    throw new Error("admin product detail list missing merchant detail");
  }

  const cCatalog = await must("/api/catalog?warehouseId=wh-contract-001");
  if (!cCatalog.items?.some((item) => item.skuId === "sku-contract-001")) {
    throw new Error("C-end catalog did not see merchant goods");
  }

  const cProductDetail = await must("/api/shop/product/sku-contract-001?warehouseId=wh-contract-001");
  if (cProductDetail.detail?.mainImage !== "https://example.com/sku-contract-main.jpg") {
    throw new Error("C-end product detail did not use admin-maintained main image");
  }
  if (cProductDetail.goods?.merchantCode !== "ERP-SKU-001") {
    throw new Error("C-end product did not expose merchantCode");
  }
  if ((cProductDetail.detail?.detailImages || []).length !== 2) {
    throw new Error("C-end product detail did not expose admin-maintained detail images");
  }

  const category = await must(
    "/api/admin/categories/upsert",
    "POST",
    { id: "contract-cat", name: "合同分类", icon: "酒", sortOrder: 99, status: "ON" },
    adminToken
  );
  if (category.category?.id !== "contract-cat") {
    throw new Error("category upsert failed");
  }
  await must("/api/admin/categories/delete", "POST", { id: "contract-cat" }, adminToken);

  const banner = await must(
    "/api/admin/banners/upsert",
    "POST",
    { id: "contract-banner", title: "合同 Banner", subtitle: "测试", sortOrder: 99, status: "ON" },
    adminToken
  );
  if (banner.banner?.id !== "contract-banner") {
    throw new Error("banner upsert failed");
  }
  await must("/api/admin/banners/delete", "POST", { id: "contract-banner" }, adminToken);

  const forbidden = await request(
    "/api/admin/catalog/upsert",
    "POST",
    {
      warehouseId: "wh-other",
      skuId: "sku-forbidden",
      name: "越权商品",
      price: 1,
      stock: 1
    },
    merchantToken
  );
  if (forbidden.status !== 403) {
    throw new Error(`merchant cross-warehouse write should be forbidden, got ${forbidden.status}`);
  }

  return {
    admin: adminLogin.account.username,
    merchant: merchantLogin.account.username,
    warehouseId: "wh-contract-001",
    skuId: "sku-contract-001"
  };
}

async function main() {
  mkdirSync(join(process.cwd(), "data"), { recursive: true });
  const startedAt = Date.now();
  const serverProc = spawn("node", ["src/bootstrap.js"], {
    cwd: process.cwd(),
    stdio: "inherit",
    env: {
      ...process.env,
      NODE_ENV: "staging",
      PORT: String(PORT),
      MALL_DB_PATH: DB_PATH,
      MALL_BOOTSTRAP_SEED_PROFILE: "preprod",
      MALL_ENABLE_DEFAULT_SHOP_SEED: "false",
      MALL_ENABLE_DEFAULT_RIDER_SEED: "false",
      WECHAT_REFUND_MODE: process.env.WECHAT_REFUND_MODE || "MOCK"
    }
  });

  try {
    await waitForHealth();
    const report = await runContract();
    report.elapsedMs = Date.now() - startedAt;
    report.dbPath = DB_PATH;
    console.log("ADMIN_MERCHANT_CONTRACT_OK", JSON.stringify(report, null, 2));
  } catch (err) {
    console.error("ADMIN_MERCHANT_CONTRACT_FAILED", err?.stack || err?.message || err);
    process.exitCode = 1;
  } finally {
    serverProc.kill("SIGTERM");
    await sleep(300);
    rmSync(DB_PATH, { force: true });
  }
}

await main();
