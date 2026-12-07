import { expect, test, type Locator } from "@playwright/test";

/**
 * Reads the rendered colours of a control and the first opaque ancestor
 * background, then returns a WCAG contrast ratio. This guards the regression
 * where a light `outline` button was recoloured on a dark hero and rendered
 * white-on-white.
 */
async function readableControl(locator: Locator) {
  return locator.evaluate((element) => {
    type Rgba = { r: number; g: number; b: number; a: number };

    const parse = (value: string): Rgba | null => {
      const match = value.match(/rgba?\(([^)]+)\)/);
      if (!match) return null;
      const parts = match[1].split(",").map((part) => Number.parseFloat(part.trim()));
      return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
    };

    const luminance = ({ r, g, b }: Rgba) => {
      const channel = (value: number) => {
        const scaled = value / 255;
        return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
    };

    const style = window.getComputedStyle(element);
    const foreground = parse(style.color);
    let node: Element | null = element;
    let background = parse(style.backgroundColor);
    while (node && (!background || background.a === 0)) {
      node = node.parentElement;
      if (node) background = parse(window.getComputedStyle(node).backgroundColor);
    }

    const opaqueBackground = background ?? { r: 255, g: 255, b: 255, a: 1 };
    const foregroundLuminance = foreground ? luminance(foreground) : 0;
    const backgroundLuminance = luminance(opaqueBackground);
    const lighter = Math.max(foregroundLuminance, backgroundLuminance);
    const darker = Math.min(foregroundLuminance, backgroundLuminance);

    return {
      ratio: (lighter + 0.05) / (darker + 0.05),
      color: style.color,
      background: opaqueBackground,
      borderWidth: Number.parseFloat(style.borderTopWidth),
      href: element.getAttribute("href"),
    };
  });
}

test.describe("public pages", () => {
  test("home shows a legible guide-registration CTA", async ({ page }) => {
    await page.goto("/");

    const cta = page
      .locator("section")
      .first()
      .getByRole("link", { name: /join as a guide|rehber olarak katıl/i })
      .first();

    await expect(cta).toBeVisible();
    await expect(cta).toHaveAttribute("href", /\/(en|tr)\/register\/guide$/);

    const appearance = await readableControl(cta);
    expect(appearance.href).toContain("/register/guide");
    expect(appearance.borderWidth).toBeGreaterThan(0);
    expect(appearance.ratio).toBeGreaterThanOrEqual(4.5);
  });

  test("guide search lists profiles in English", async ({ page }) => {
    await page.goto("/en/guides");

    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator('a[href^="/en/guides/"]').first()).toBeVisible();
  });

  test("guide search loads in Turkish", async ({ page }) => {
    const response = await page.goto("/tr/guides");

    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("signed-out dashboard redirects to login", async ({ page }) => {
    await page.goto("/en/dashboard");
    await expect(page).toHaveURL(/\/en\/login/);
  });
});
