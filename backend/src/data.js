export const warehouses = [
  {
    id: "wh-sh-pd-001",
    name: "浦东 1 号前置仓",
    city: "上海",
    lat: 31.22812,
    lng: 121.54435,
    serviceRadiusKm: 4.5,
    businessHours: "09:00-23:30",
    serviceAreaPolygon: [
      [31.255, 121.508],
      [31.255, 121.578],
      [31.205, 121.592],
      [31.188, 121.525]
    ]
  },
  {
    id: "wh-sh-jg-002",
    name: "静安 2 号前置仓",
    city: "上海",
    lat: 31.23331,
    lng: 121.4597,
    serviceRadiusKm: 5,
    businessHours: "10:00-23:00",
    serviceAreaPolygon: [
      [31.255, 121.435],
      [31.255, 121.495],
      [31.215, 121.505],
      [31.205, 121.445]
    ]
  },
  {
    id: "wh-sh-mh-003",
    name: "闵行 3 号前置仓",
    city: "上海",
    lat: 31.11156,
    lng: 121.37779,
    serviceRadiusKm: 6,
    businessHours: "09:30-22:30",
    serviceAreaPolygon: [
      [31.145, 121.335],
      [31.145, 121.435],
      [31.075, 121.445],
      [31.062, 121.355]
    ]
  }
];

export const catalogByWarehouse = {
  "wh-sh-pd-001": [
    { skuId: "sku-001", name: "青岛经典 500ml*12", price: 72, stock: 38, abv: "4.3%" },
    { skuId: "sku-002", name: "百威 500ml*12", price: 85, stock: 26, abv: "4.5%" },
    { skuId: "sku-003", name: "江小白 100ml*6", price: 66, stock: 14, abv: "40%" }
  ],
  "wh-sh-jg-002": [
    { skuId: "sku-001", name: "青岛经典 500ml*12", price: 73, stock: 30, abv: "4.3%" },
    { skuId: "sku-004", name: "1664 白啤 330ml*24", price: 138, stock: 22, abv: "5%" },
    { skuId: "sku-005", name: "杰克丹尼 700ml", price: 188, stock: 9, abv: "40%" }
  ],
  "wh-sh-mh-003": [
    { skuId: "sku-002", name: "百威 500ml*12", price: 83, stock: 40, abv: "4.5%" },
    { skuId: "sku-006", name: "乌苏红罐 500ml*12", price: 89, stock: 28, abv: "4%" },
    { skuId: "sku-007", name: "牛栏山二锅头 500ml", price: 36, stock: 33, abv: "42%" }
  ]
};
