import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, Home, LayoutGrid, ReceiptText, Search, ShoppingCart } from "lucide-react";
import { useState, type FormEvent } from "react";

import { LOGO_SQUARE } from "@/lib/assets";
import { BRAND, resolveFacebookHref, resolveShopeeHref, resolveTiktokHref } from "@/lib/brand";
import { FacebookIcon, ShopeeIcon, TikTokIcon, ZaloIcon } from "@/components/site/shop-links";
import { resolvePublicZaloHref } from "@/domain/public-contact";
import { useCart } from "@/lib/cart";
import { publicConfigQueryOptions } from "@/lib/catalog.functions";

const TOP_LINKS = [
  { to: "/chinh-sach", label: "Chính sách" },
  { to: "/huong-dan", label: "Hướng dẫn" },
  { to: "/tra-cuu", label: "Tra cứu đơn" },
  { to: "/lien-he", label: "Liên hệ" },
] as const;

const TABS = [
  { to: "/", label: "Trang chủ", icon: Home, exact: true },
  { to: "/san-pham", label: "Danh mục", icon: LayoutGrid, exact: false },
  { to: "/gio-hang", label: "Giỏ hàng", icon: ShoppingCart, exact: false },
  { to: "/tra-cuu", label: "Đơn hàng", icon: ReceiptText, exact: false },
] as const;

export function CartButton({ tone = "light" }: { tone?: "light" | "dark" }) {
  const { count } = useCart();
  return (
    <Link
      to="/gio-hang"
      data-cart-icon
      aria-label={count ? `Giỏ hàng, ${count} sản phẩm` : "Giỏ hàng"}
      className={`relative grid size-10 shrink-0 place-items-center rounded-full ${tone === "light" ? "bg-white/12 text-white ring-1 ring-white/20 hover:bg-white/20" : "text-foreground"}`}
    >
      <ShoppingCart className="size-[22px]" />
      {count > 0 ? (
        <span className="absolute -right-1 -top-1 min-w-5 rounded-full border-2 border-white bg-cta shadow-sm px-1 text-center text-[11px] font-bold leading-4 text-cta-foreground">
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </Link>
  );
}

function SearchBox({ defaultValue = "" }: { defaultValue?: string | undefined }) {
  const navigate = useNavigate();
  const [q, setQ] = useState(defaultValue);
  function submit(event: FormEvent) {
    event.preventDefault();
    const text = q.trim();
    navigate({ to: "/san-pham", search: text ? { q: text } : {} });
  }
  return (
    <form role="search" onSubmit={submit} className="flex min-w-0 flex-1 items-center gap-2 rounded-full bg-white/95 pl-3.5 pr-1 shadow-[0_6px_18px_-10px_rgb(18_48_71/0.6)] ring-1 ring-white/60 focus-within:bg-white focus-within:ring-2 focus-within:ring-white">
      <Search className="size-4 shrink-0 text-brand-blue" aria-hidden />
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Tìm ảnh tráng gương, thời khóa biểu…"
        aria-label="Tìm sản phẩm"
        className="h-10 min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
      />
      <button type="submit" className="btn-cta hidden h-8 shrink-0 px-6 text-sm md:block">
        Tìm
      </button>
    </form>
  );
}

/**
 * Thanh trên kiểu app sàn: cam đỏ, ô tìm kiếm, giỏ hàng. Thanh tab dưới trên điện thoại.
 * `back`: hiện nút quay lại (trang chi tiết, giỏ, thanh toán). `hideTabs`: trang có thanh mua riêng.
 */
export function SiteHeader({ back, title, hideTabs, query }: { back?: boolean; title?: string; hideTabs?: boolean; query?: string | undefined }) {
  const router = useRouter();
  const config = useQuery(publicConfigQueryOptions);
  const showZalo = config.data?.showZalo === true && Boolean(config.data.zalo);
  const phone = showZalo ? config.data?.phone ?? "" : "";
  const zalo = showZalo ? resolvePublicZaloHref(config.data) : "";
  const tiktok = resolveTiktokHref(config.data?.tiktokUrl);
  const shopee = resolveShopeeHref(config.data?.shopeeUrl);
  const facebook = resolveFacebookHref(config.data?.facebookUrl);
  const socials = [
    ...(showZalo ? [{ key: "zalo", href: zalo, label: phone ? `Zalo ${phone}` : "Zalo", Icon: ZaloIcon }] : []),
    { key: "tiktok", href: tiktok, label: "TikTok Shop", Icon: TikTokIcon },
    { key: "shopee", href: shopee, label: "Shopee", Icon: ShopeeIcon },
    { key: "facebook", href: facebook, label: "Fanpage", Icon: FacebookIcon },
  ];
  return (
    <>
      <header className="glass-header sticky top-0 z-40 text-white">
        <div className="mx-auto flex h-9 max-w-6xl items-center justify-end gap-2.5 px-3 md:hidden">
          {socials.map((item) => (
            <a
              key={item.key}
              href={item.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${item.label} (mở tab mới)`}
              className="grid size-7 place-items-center opacity-95 hover:opacity-100"
            >
              <item.Icon className="size-6" />
            </a>
          ))}
        </div>
        <div className="mx-auto hidden h-8 max-w-6xl items-center justify-between px-6 text-xs md:flex">
          <span className="opacity-85">{config.data?.address?.trim() || BRAND.address}</span>
          <nav className="flex min-w-0 items-center gap-3 overflow-x-auto lg:gap-5">
            {socials.map((item) => (
              <a
                key={item.key}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${item.label} (mở tab mới)`}
                className="inline-flex items-center gap-1.5 opacity-90 hover:opacity-100"
              >
                <item.Icon className="size-3.5" />
                {item.label}
              </a>
            ))}
            {TOP_LINKS.map((item) => (
              <Link key={item.to} to={item.to} className="opacity-90 hover:opacity-100">
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-3 md:h-20 md:gap-6 md:px-6">
          {back ? (
            <button
              type="button"
              aria-label="Quay lại"
              onClick={() => (window.history.length > 1 ? router.history.back() : router.navigate({ to: "/" }))}
              className="grid size-10 shrink-0 place-items-center rounded-full md:hidden"
            >
              <ChevronLeft className="size-6" />
            </button>
          ) : (
            <Link to="/" aria-label={BRAND.name} className="shrink-0 md:hidden">
              <img src={LOGO_SQUARE} alt="" className="size-9 rounded-full bg-white object-contain p-0.5 shadow-[0_4px_12px_-6px_rgb(0_0_0/0.5)]" />
            </Link>
          )}
          <Link to="/" className="hidden shrink-0 items-center gap-3 md:flex">
            <img src={LOGO_SQUARE} alt="" className="size-12 rounded-full bg-white object-contain p-1 shadow-[0_6px_16px_-8px_rgb(0_0_0/0.5)]" />
            <span className="text-xl font-extrabold leading-tight tracking-tight">
              Nhà In
              <span className="block text-base font-bold opacity-95">Thiên Thiên</span>
            </span>
          </Link>
          {title ? (
            <h1 className="min-w-0 flex-1 truncate text-base font-semibold md:hidden">{title}</h1>
          ) : null}
          <div className={title ? "hidden min-w-0 flex-1 md:flex" : "flex min-w-0 flex-1"}>
            <SearchBox defaultValue={query} />
          </div>
          <CartButton />
        </div>
      </header>
      {hideTabs ? null : (
        <nav
          className="site-bottom-nav glass-bar fixed inset-x-0 bottom-0 z-50 pb-[env(safe-area-inset-bottom)] md:hidden"
          aria-label="Điều hướng"
        >
          <ul className="grid grid-cols-4">
            {TABS.map((tab) => (
              <li key={tab.to}>
                <Link
                  to={tab.to}
                  activeOptions={{ exact: tab.exact }}
                  className="group flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-[#5b6b7a]"
                  activeProps={{ className: "is-active !text-brand-blue font-semibold" }}
                >
                  <span className="grid h-7 w-12 place-items-center rounded-full transition-colors group-[.is-active]:bg-brand-blue-soft">
                    <tab.icon className="size-5" {...(tab.to === "/gio-hang" ? { "data-cart-icon": "" } : {})} />
                  </span>
                  {tab.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </>
  );
}
