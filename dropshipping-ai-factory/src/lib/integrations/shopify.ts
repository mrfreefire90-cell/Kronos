// Shopify Admin GraphQL API client. Docs: https://shopify.dev/docs/api/admin-graphql
// Required access scopes: write_products, read_orders, read_fulfillments, read_inventory.
import { integrations } from "../config";
import type { ProductDraft } from "../schemas";

async function gql<T = any>(query: string, variables: Record<string, unknown> = {}, fetchImpl: typeof fetch = fetch): Promise<T> {
  const cfg = integrations.shopify();
  if (!cfg.storeDomain || !cfg.accessToken) throw new Error("Shopify is not configured.");
  const res = await fetchImpl(`https://${cfg.storeDomain}/admin/api/${cfg.apiVersion}/graphql.json`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": cfg.accessToken },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`Shopify ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const body = (await res.json()) as any;
  if (body.errors?.length) throw new Error(`Shopify GraphQL: ${JSON.stringify(body.errors).slice(0, 300)}`);
  return body.data as T;
}

export async function shopifyPing() {
  const d = await gql<{ shop: { name: string; myshopifyDomain: string } }>(`{ shop { name myshopifyDomain } }`);
  return { ok: true, shop: d.shop.name };
}

/** Creates the product (status ACTIVE or DRAFT) and sets the price on its default variant. */
export async function shopifyCreateProduct(draft: ProductDraft, status: "ACTIVE" | "DRAFT", fetchImpl: typeof fetch = fetch) {
  const created = await gql(
    `mutation CreateProduct($product: ProductCreateInput!) {
      productCreate(product: $product) {
        product { id handle status variants(first: 1) { nodes { id } } }
        userErrors { field message }
      }
    }`,
    {
      product: {
        title: draft.title,
        descriptionHtml: draft.descriptionHtml,
        tags: draft.tags,
        status,
        seo: { title: draft.seoTitle, description: draft.seoDescription },
      },
    },
    fetchImpl,
  );
  const errs = created.productCreate.userErrors;
  if (errs?.length) throw new Error(`Shopify productCreate: ${errs.map((e: any) => e.message).join("; ")}`);
  const product = created.productCreate.product;
  const variantId = product.variants.nodes[0]?.id;
  if (variantId) {
    const upd = await gql(
      `mutation SetPrice($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
        productVariantsBulkUpdate(productId: $productId, variants: $variants) { userErrors { field message } }
      }`,
      {
        productId: product.id,
        variants: [
          {
            id: variantId,
            price: draft.priceUsd.toFixed(2),
            ...(draft.compareAtPriceUsd ? { compareAtPrice: draft.compareAtPriceUsd.toFixed(2) } : {}),
          },
        ],
      },
      fetchImpl,
    );
    const vErrs = upd.productVariantsBulkUpdate.userErrors;
    if (vErrs?.length) throw new Error(`Shopify price update: ${vErrs.map((e: any) => e.message).join("; ")}`);
  }
  return { productId: product.id as string, handle: product.handle as string, status: product.status as string };
}

export async function shopifyRecentOrders(first = 50) {
  const d = await gql(
    `query Orders($first: Int!) {
      orders(first: $first, sortKey: CREATED_AT, reverse: true) {
        nodes {
          id name createdAt displayFinancialStatus displayFulfillmentStatus
          totalPriceSet { shopMoney { amount currencyCode } }
        }
      }
    }`,
    { first },
  );
  return d.orders.nodes as Array<{
    id: string;
    name: string;
    createdAt: string;
    displayFinancialStatus: string;
    displayFulfillmentStatus: string;
    totalPriceSet: { shopMoney: { amount: string; currencyCode: string } };
  }>;
}
