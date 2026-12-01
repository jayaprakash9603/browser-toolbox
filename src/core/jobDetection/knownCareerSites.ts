/**
 * Known employer career sites (from the curated list of product and service companies).
 *
 * Evidence family B only: a hostname hint worth a few points. It can never open a popup
 * on its own. Entries are `host` (the whole host is a careers site) or `host/path-prefix`
 * (only that path on a general corporate domain is a careers section).
 *
 * Matching is exact-or-subdomain on the host, never a substring, so
 * `careers.google.com.evil.test` does not match `google.com/about/careers`.
 */

export const KNOWN_CAREER_SITE_ENTRIES: readonly string[] = [
  // Product-based
  'careers.microsoft.com', 'google.com/about/careers', 'amazon.jobs', 'jobs.apple.com', 'metacareers.com',
  'careers.adobe.com', 'careers.salesforce.com', 'oracle.com/in/careers', 'jobs.sap.com',
  'nvidia.com/en-us/about-nvidia/careers', 'jobs.intel.com', 'jobs.cisco.com', 'careers.qualcomm.com',
  'careers.amd.com', 'ibm.com/careers', 'careers.servicenow.com', 'atlassian.com/company/careers',
  'intuit.com/careers', 'paypal.com/us/webapps/mpp/jobs', 'jobs.netflix.com', 'uber.com/us/en/careers',
  'careers.airbnb.com', 'careers.linkedin.com', 'stripe.com/jobs', 'careers.zoom.us', 'jobs.dropbox.com',
  'workday.com/en-us/company/careers.html', 'autodesk.com/careers', 'jobs.dell.com', 'jobs.hp.com',
  'samsung.com/in/about-us/careers', 'sonyjobs.com', 'qualtrics.com/careers', 'careers.broadcom.com',
  'redhat.com/en/jobs', 'careers.netapp.com', 'nutanix.com/company/careers', 'careers.commvault.com',
  'elastic.co/about/careers', 'mongodb.com/company/careers', 'confluent.io/careers',
  'cloudflare.com/careers/jobs', 'careers.datadoghq.com', 'careers.snowflake.com', 'twilio.com/en-us/company/jobs',
  'about.gitlab.com/jobs', 'github.careers', 'jobs.paloaltonetworks.com', 'fortinet.com/corporate/careers',
  'careers.synopsys.com', 'cadence.com/en_US/home/company/careers.html', 'zoho.com/careers.html',
  'freshworks.com/company/careers', 'browserstack.com/careers', 'postman.com/company/careers', 'razorpay.com/jobs',
  'phonepe.com/careers', 'paytm.com/careers', 'flipkartcareers.com', 'meesho.io/jobs', 'careers.swiggy.com',
  'eternal.com/careers', 'groww.in/careers', 'zerodha.com/careers', 'careers.cred.club', 'dream11.com/careers',
  'careers.makemytrip.com', 'olacabs.com/careers', 'atherenergy.com/careers', 'inmobi.com/company/careers',
  'sharechat.com/careers', 'juspay.io/careers', 'delhivery.com/careers', 'urbancompany.com/careers',
  'policybazaar.com/careers', 'tataelxsi.com/careers', 'tatatechnologies.com/careers', 'ltts.com/careers',
  'kpit.com/careers', 'persistent.com/careers', 'careers.mphasis.com', 'hexaware.com/careers', 'coforge.com/careers',
  'birlasoft.com/careers', 'zensar.com/careers', 'amdocs.com/careers', 'sas.com/en_us/careers.html',
  'mathworks.com/company/jobs.html', '3ds.com/careers', 'figma.com/careers', 'canva.com/careers',
  'epicgames.com/site/en-US/careers', 'careers.unity.com', 'ea.com/careers', 'take2games.com/careers',
  'careers.booking.com', 'careers.expediagroup.com', 'indeed.com/careers', 'tesla.com/careers', 'bosch.in/careers',
  // Service-based
  'tcs.com/careers/india', 'infosys.com/careers.html', 'accenture.com/in-en/careers', 'hcltech.com/careers',
  'careers.wipro.com', 'careers.cognizant.com', 'capgemini.com/careers', 'careers.techmahindra.com',
  'ltimindtree.com/careers', 'deloitte.com/global/en/careers.html', 'careers.dxc.com', 'careers.nttdata.com',
  'cgi.com/en/careers', 'kyndryl.com/us/en/careers', 'atos.net/en/careers', 'global.fujitsu/en/about/careers',
  'ust.com/en/careers', 'soprasteria.com/careers', 'virtusa.com/careers', 'mastek.com/careers',
  'happiestminds.com/careers', 'cigniti.com/careers', 'expleo.com/global/en/careers', 'epam.com/careers',
  'thoughtworks.com/careers', 'globant.com/careers', 'publicissapient.com/careers', 'slalom.com/careers',
  'careers.guidehouse.com', 'boozallen.com/careers.html', 'mckinsey.com/careers', 'careers.bcg.com',
  'bain.com/careers', 'ey.com/en_in/careers', 'kpmg.com/in/en/home/careers.html', 'pwc.in/careers.html',
  'grantthornton.in/careers', 'protiviti.com/in-en/careers', 'careers.alight.com', 'jobs.concentrix.com',
  'tp.com/en-us/careers', 'genpact.com/careers', 'exlservice.com/careers', 'wns.com/careers',
  'sutherlandglobal.com/careers', 'foundever.com/careers', 'taskus.com/careers', 'wipropari.com/careers',
  'cyient.com/careers', 'quest-global.com/careers', 'tuvsud.com/en/careers', 'sgs.com/en/careers',
  'careers.bureauveritas.com', 'rsystems.com/careers', 'marlabs.com/careers', 'sonata-software.com/careers',
  'nagarro.com/en/careers', 'globallogic.com/careers', 'sasken.com/careers', 'maveric-systems.com/careers',
  'intellectdesign.com/careers', 'alten.com/careers', 'akkodis.com/en/careers', 'jobs.harman.com',
  'ericsson.com/en/careers', 'nokia.com/about-us/careers', 'orange-business.com/en/careers', 'careers.vodafone.com',
  'tatacommunications.com/careers', 'careers.jio.com', 'airtel.in/careers', 'indium.tech/careers',
  'ideas2it.com/careers', 'calsoftinc.com/careers', 'xoriant.com/careers', 'citiustech.com/careers',
  'itcinfotech.com/careers', 'hexagon.com/company/careers', 'larsentoubro.com/careers',
]

export interface KnownCareerSite {
  host: string
  /** Path prefix that marks the careers section; empty means the whole host is a careers site. */
  pathPrefix: string
}

function parseEntry(entry: string): KnownCareerSite | null {
  const slash = entry.indexOf('/')
  const host = (slash === -1 ? entry : entry.slice(0, slash)).toLowerCase()
  const pathPrefix = slash === -1 ? '' : entry.slice(slash).toLowerCase()
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(host)) return null
  return { host, pathPrefix }
}

export const KNOWN_CAREER_SITES: readonly KnownCareerSite[] = KNOWN_CAREER_SITE_ENTRIES.map(parseEntry).filter(
  (site): site is KnownCareerSite => site !== null,
)

/**
 * True when the hostname (exact or subdomain) belongs to a known career site and, for
 * a path-scoped entry, the pathname sits under that section.
 */
export function matchKnownCareerSite(hostname: string, pathname: string): KnownCareerSite | null {
  const host = hostname.toLowerCase()
  const path = pathname.toLowerCase()
  for (const site of KNOWN_CAREER_SITES) {
    const hostMatches = host === site.host || host.endsWith(`.${site.host}`)
    if (!hostMatches) continue
    if (site.pathPrefix === '' || path.startsWith(site.pathPrefix)) return site
  }
  return null
}
