/**
 * Framework snippet builders ported from vendor/letxpath/panel/helpers.tsx and panel/constants.ts.
 * Copyright (c) 2020 Koushik Chatterjee, BSD-3-Clause (see vendor/letxpath/LICENSE).
 *
 * Pure string builders: no React, no DOM, no vendor imports. Lives in core so the studio panel can use it without
 * pulling the vendored Playwright generator into its bundle. The host overlay (src/letxpath-host/snippets.ts)
 * re-exports these and adds the one builder that needs the vendor.
 * Differences from upstream:
 * - Values are emitted as JSON string literals, which are valid in Java, C#, Python and JavaScript.
 *   Upstream interpolated raw values and broke on quotes.
 * - C# (Selenium .NET) is added. Upstream only produced it inside recorder output.
 */
import { escapeCssAttr, escapeCssIdent } from './escape'
import type { LocatorBy, PomAction, PomLanguage, PomNames, PomTemplates } from './letxpathTypes'

/** Default page-object templates, copied from upstream panel/constants.ts DEFAULT_TEMPLATES. */
export const DEFAULT_POM_TEMPLATES: Record<PomLanguage, PomTemplates> = {
  jscs: {
    click: 'private ${vn} = ${lc};\nasync clickOn${mn}(){\n  await this.click(this.${vn})\n}',
    send: 'private ${vn} = ${lc};\nasync enter${mn}(value){\n  await this.sendKeys(this.${vn}, value)\n}',
    text: 'private ${vn} = ${lc};\nasync get${mn}Text(){\n  return await this.getText(this.${vn})\n}',
    attr: 'private ${vn} = ${lc};\nasync get${mn}Attr(attribute){\n  return await this.getAttribute(this.${vn}, attribute)\n}',
  },
  javacs: {
    click: '${lc} private WebElement ${vn};\npublic void clickOn${mn}(){\n  this.click(this.${vn});\n}',
    send: '${lc} private WebElement ${vn};\npublic void enter${mn}(String value){\n  this.type(this.${vn}, value);\n}',
    text: '${lc} private WebElement ${vn};\npublic String get${mn}Text(){\n  return this.getText(this.${vn});\n}',
    attr: '${lc} private WebElement ${vn};\npublic String get${mn}Attr(String attribute){\n  return this.getAttribute(this.${vn}, attribute);\n}',
  },
}

/** JSON string literal. Valid in Java, C#, Python and JavaScript for the values locators use. */
export function stringLiteral(value: string): string {
  return JSON.stringify(value)
}

export function seleniumJavaLocator(by: LocatorBy, value: string): string {
  const v = stringLiteral(value)
  switch (by) {
    case 'css':
      return `driver.findElement(By.cssSelector(${v}))`
    case 'className':
      return `driver.findElement(By.className(${v}))`
    case 'tagName':
      return `driver.findElement(By.tagName(${v}))`
    case 'linkText':
      return `driver.findElement(By.linkText(${v}))`
    case 'partialLinkText':
      return `driver.findElement(By.partialLinkText(${v}))`
    case 'id':
      return `driver.findElement(By.id(${v}))`
    case 'name':
      return `driver.findElement(By.name(${v}))`
    default:
      return `driver.findElement(By.xpath(${v}))`
  }
}

export function seleniumCSharpLocator(by: LocatorBy, value: string): string {
  const v = stringLiteral(value)
  switch (by) {
    case 'css':
      return `driver.FindElement(By.CssSelector(${v}))`
    case 'className':
      return `driver.FindElement(By.ClassName(${v}))`
    case 'tagName':
      return `driver.FindElement(By.TagName(${v}))`
    case 'linkText':
      return `driver.FindElement(By.LinkText(${v}))`
    case 'partialLinkText':
      return `driver.FindElement(By.PartialLinkText(${v}))`
    case 'id':
      return `driver.FindElement(By.Id(${v}))`
    case 'name':
      return `driver.FindElement(By.Name(${v}))`
    default:
      return `driver.FindElement(By.XPath(${v}))`
  }
}

export function seleniumPythonLocator(by: LocatorBy, value: string): string {
  const v = stringLiteral(value)
  switch (by) {
    case 'css':
      return `driver.find_element(by=By.CSS_SELECTOR, value=${v})`
    case 'className':
      return `driver.find_element(by=By.CLASS_NAME, value=${v})`
    case 'tagName':
      return `driver.find_element(by=By.TAG_NAME, value=${v})`
    case 'linkText':
      return `driver.find_element(by=By.LINK_TEXT, value=${v})`
    case 'partialLinkText':
      return `driver.find_element(by=By.PARTIAL_LINK_TEXT, value=${v})`
    case 'id':
      return `driver.find_element(by=By.ID, value=${v})`
    case 'name':
      return `driver.find_element(by=By.NAME, value=${v})`
    default:
      return `driver.find_element(by=By.XPATH, value=${v})`
  }
}

export function protractorLocator(by: LocatorBy, value: string): string {
  const v = stringLiteral(value)
  switch (by) {
    case 'css':
      return `element(by.css(${v}))`
    case 'className':
      return `element(by.className(${v}))`
    case 'tagName':
      return `element(by.tagName(${v}))`
    case 'linkText':
      return `element(by.linkText(${v}))`
    case 'partialLinkText':
      return `element(by.partialLinkText(${v}))`
    case 'id':
      return `element(by.id(${v}))`
    case 'name':
      return `element(by.name(${v}))`
    default:
      return `element(by.xpath(${v}))`
  }
}

export function cypressLocator(by: LocatorBy, value: string): string {
  switch (by) {
    case 'css':
    case 'tagName':
      return `cy.get(${stringLiteral(value)})`
    case 'className':
      return `cy.get(${stringLiteral(`.${escapeCssIdent(value)}`)})`
    case 'id':
      return `cy.get(${stringLiteral(`#${escapeCssIdent(value)}`)})`
    case 'name':
      return `cy.get(${stringLiteral(`[name="${escapeCssAttr(value)}"]`)})`
    case 'linkText':
    case 'partialLinkText':
      return `cy.contains(${stringLiteral(value)})`
    default:
      return `cy.xpath(${stringLiteral(value)})`
  }
}

/** Playwright selector string for a locator, then rendered in the requested language. */
export function playwrightSelectorFor(by: LocatorBy, value: string): string {
  switch (by) {
    case 'xpath':
      return `xpath=${value}`
    case 'id':
      return `#${escapeCssIdent(value)}`
    case 'className':
      return `.${escapeCssIdent(value)}`
    case 'name':
      return `[name="${escapeCssAttr(value)}"]`
    case 'linkText':
      return `text="${value.replace(/"/g, '\\"')}"`
    case 'partialLinkText':
      return `a:has-text("${value.replace(/"/g, '\\"')}")`
    default:
      return value
  }
}

/** Renders the locator declaration used inside a page-object template. */
export function pomLocatorDeclaration(language: PomLanguage, by: LocatorBy, value: string): string {
  if (language === 'jscs') return protractorLocator(by, value)
  const v = stringLiteral(value)
  switch (by) {
    case 'css':
      return `@FindBy(css = ${v})\n`
    case 'className':
      return `@FindBy(className = ${v})\n`
    case 'tagName':
      return `@FindBy(tagName = ${v})\n`
    case 'linkText':
      return `@FindBy(linkText = ${v})\n`
    case 'partialLinkText':
      return `@FindBy(partialLinkText = ${v})\n`
    case 'id':
      return `@FindBy(id = ${v})\n`
    case 'name':
      return `@FindBy(name = ${v})\n`
    default:
      return `@FindBy(xpath = ${v})\n`
  }
}

/** Fills ${lc}, ${vn} and ${mn}. Same order as upstream getCustomSnippet. */
export function compilePomTemplate(template: string, locator: string, names: PomNames): string {
  return template
    .replaceAll('${lc}', locator)
    .replaceAll('${vn}', names.variable)
    .replaceAll('${mn}', names.method)
    .trim()
}

/** Page-object snippet for one action. A blank custom template falls back to the default. */
export function pomSnippet(input: {
  language: PomLanguage
  action: PomAction
  by: LocatorBy
  value: string
  names: PomNames
  templates?: Partial<PomTemplates>
}): string {
  const custom = input.templates?.[input.action]
  const template = custom && custom.trim() !== '' ? custom : DEFAULT_POM_TEMPLATES[input.language][input.action]
  const locator = pomLocatorDeclaration(input.language, input.by, input.value)
  return compilePomTemplate(template, locator, input.names)
}
