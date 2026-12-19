import { describe, expect, it } from 'vitest'
import {
  DEFAULT_POM_TEMPLATES,
  compilePomTemplate,
  cypressLocator,
  playwrightLocator,
  pomSnippet,
  protractorLocator,
  seleniumCSharpLocator,
  seleniumJavaLocator,
  seleniumPythonLocator,
  stringLiteral,
} from '@letxpath/snippets'

describe('stringLiteral', () => {
  it('produces a JSON string literal that is valid for every target language', () => {
    expect(stringLiteral('say "hi"')).toBe('"say \\"hi\\""')
    expect(stringLiteral("it's")).toBe(`"it's"`)
    expect(stringLiteral('a\\b')).toBe('"a\\\\b"')
  })
})

describe('Selenium and Protractor locators', () => {
  it('quotes XPath values that contain single quotes for Java', () => {
    expect(seleniumJavaLocator('xpath', "//input[@id='user']")).toBe(
      `driver.findElement(By.xpath("//input[@id='user']"))`,
    )
  })

  it('maps css and id to the matching Java By family', () => {
    expect(seleniumJavaLocator('css', '#user')).toBe('driver.findElement(By.cssSelector("#user"))')
    expect(seleniumJavaLocator('id', 'user')).toBe('driver.findElement(By.id("user"))')
  })

  it('renders Python with keyword arguments', () => {
    expect(seleniumPythonLocator('name', 'username')).toBe(
      'driver.find_element(by=By.NAME, value="username")',
    )
  })

  it('renders C# with PascalCase By factories', () => {
    expect(seleniumCSharpLocator('css', '#user')).toBe('driver.FindElement(By.CssSelector("#user"))')
    expect(seleniumCSharpLocator('linkText', 'Sign in')).toBe('driver.FindElement(By.LinkText("Sign in"))')
  })

  it('renders Protractor element lookups', () => {
    expect(protractorLocator('name', 'username')).toBe('element(by.name("username"))')
  })
})

describe('Cypress locators', () => {
  it('uses cy.get for ids, class names, and names', () => {
    expect(cypressLocator('id', 'user')).toBe('cy.get("#user")')
    expect(cypressLocator('className', 'primary')).toBe('cy.get(".primary")')
    expect(cypressLocator('name', 'user"name')).toBe('cy.get("[name=\\"user\\\\\\"name\\"]")')
  })

  it('uses cy.contains for link text and cy.xpath for XPath', () => {
    expect(cypressLocator('linkText', 'Sign in')).toBe('cy.contains("Sign in")')
    expect(cypressLocator('xpath', "//a[@title='x']")).toBe(`cy.xpath("//a[@title='x']")`)
  })
})

describe('Playwright locators', () => {
  it('renders id and css selectors as expressions relative to page', () => {
    expect(playwrightLocator('javascript', 'id', 'user')).toBe("locator('#user')")
    expect(playwrightLocator('javascript', 'css', '#user')).toBe("locator('#user')")
  })

  it('renders XPath through the Playwright xpath engine with escaped quotes', () => {
    expect(playwrightLocator('javascript', 'xpath', "//input[@name='username']")).toBe(
      "locator('//input[@name=\\'username\\']')",
    )
  })
})

describe('POM templates', () => {
  it('fills ${lc}, ${vn} and ${mn} everywhere they appear', () => {
    expect(compilePomTemplate('${vn}-${vn}-${mn}-${lc}', 'L', { variable: 'a', method: 'b' })).toBe('a-a-b-L')
  })

  it('keeps the upstream default templates', () => {
    expect(DEFAULT_POM_TEMPLATES.jscs.click).toContain('clickOn${mn}')
    expect(DEFAULT_POM_TEMPLATES.javacs.send).toContain('enter${mn}(String value)')
  })

  it('renders a JavaScript Protractor page-object snippet for one action', () => {
    const snippet = pomSnippet({
      language: 'jscs',
      action: 'click',
      by: 'id',
      value: 'user',
      names: { variable: 'userField', method: 'UserField' },
    })

    expect(snippet).toContain('private userField = element(by.id("user"));')
    expect(snippet).toContain('async clickOnUserField(){')
    expect(snippet).toContain('await this.click(this.userField)')
  })

  it('renders a Java page-object snippet with a FindBy annotation', () => {
    const snippet = pomSnippet({
      language: 'javacs',
      action: 'send',
      by: 'name',
      value: 'username',
      names: { variable: 'userName', method: 'UserName' },
    })

    expect(snippet.startsWith('@FindBy(name = "username")')).toBe(true)
    expect(snippet).toContain('private WebElement userName;')
    expect(snippet).toContain('public void enterUserName(String value){')
  })

  it('uses a custom template when one is provided', () => {
    const snippet = pomSnippet({
      language: 'jscs',
      action: 'click',
      by: 'id',
      value: 'user',
      names: { variable: 'userField', method: 'UserField' },
      templates: { click: 'custom ${vn} ${lc} ${mn}' },
    })

    expect(snippet).toBe('custom userField element(by.id("user")) UserField')
  })

  it('falls back to the default template when a custom one is blank', () => {
    const snippet = pomSnippet({
      language: 'jscs',
      action: 'text',
      by: 'id',
      value: 'user',
      names: { variable: 'userField', method: 'UserField' },
      templates: { text: '   ' },
    })

    expect(snippet).toContain('async getUserFieldText(){')
  })
})
