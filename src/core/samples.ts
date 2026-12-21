import type { SampleTheme } from './types';

export const SAMPLE_THEMES: SampleTheme[] = [
  {
    id: 'flawed-editorial',
    name: 'Flawed Editorial Theme',
    description: 'Realistic Blogger theme with SAX errors, duplicate widget ID, missing SEO/OG tags, skipped headings, and blocking script.',
    xml: `<?xml version="1.0" encoding="UTF-8" ?>
<!DOCTYPE html>
<html b:version='2' xmlns='http://www.w3.org/1999/xhtml' xmlns:b='http://www.google.com/2005/gml/b' xmlns:data='http://www.google.com/2005/gml/data' xmlns:expr='http://www.google.com/2005/gml/expr'>
<head>
  <title><data:blog.pageTitle/></title>
  <link href='https://fonts.googleapis.com/css2?family=Newsreader:wght@400;600' rel='stylesheet'/>
  <script src='https://cdn.example.com/analytics.js'></script>
  <b:skin><![CDATA[
    body { margin: 0; font-family: system-ui, sans-serif; color: #111827; background: #fff; }
    .container { max-width: 960px; margin: 0 auto; padding: 24px; }
    a { color: #2563eb; }
    /* Ampersands inside CDATA are valid XML and must never be modified */
    .note::after { content: "A & B"; }
  ]]></b:skin>
</head>
<body>
  <header class='site-header'>
    <b:section class='header' id='header-section' maxwidgets='1'>
      <b:widget id='Header1' locked='true' title='Dev Journal' type='Header'>
        <b:includable id='main'>
          <h1><a expr:href='data:blog.homepageUrl'><data:title/></a></h1>
          <p>Guides on web performance & accessibility</p>
        </b:includable>
      </b:widget>
    </b:section>
  </header>

  <main class='container'>
    <b:section class='main' id='main-section' showaddelement='yes'>
      <b:widget id='Blog1' locked='true' title='Blog Posts' type='Blog'>
        <b:includable id='main'>
          <b:loop values='data:posts' var='post'>
            <article class='post'>
              <img expr:src='data:post.firstImageUrl' width='800' height='450' loading='lazy'>
              <h3><a expr:href='data:post.url'><data:post.title/></a></h3>
              <p>Read the <a href='https://example.com/guide?ref=blog&lang=en' target='_blank'>full checklist</p>
            </article>
          </b:loop>
        </b:includable>
      </b:widget>
    </b:section>

    <aside class='sidebar'>
      <b:section id='sidebar-section'>
        <b:widget id='HTML1' title='Newsletter' type='HTML'>
          <b:includable id='main'>
            <img src='https://blogger.googleusercontent.com/img/b/R29vZ2xl/demo/s1600/banner.png'/>
          </b:includable>
        </b:widget>
        <b:widget id='HTML1' title='Sponsor Box' type='HTML'>
          <b:includable id='main'>
            <p>Terms & Privacy</p>
          </b:includable>
        </b:widget>
      </b:section>
    </aside>
  </main>
  <script src='https://cdn.example.com/widget.js'></script>
</body>
</html>`,
  },
  {
    id: 'clean-production',
    name: 'Clean Production Theme',
    description: 'Strict XHTML Blogger theme passing XML, SEO, Accessibility, and Core Web Vitals checks.',
    xml: `<?xml version="1.0" encoding="UTF-8" ?>
<!DOCTYPE html>
<html b:css='false' b:js='false' b:version='2' lang='en' xmlns='http://www.w3.org/1999/xhtml' xmlns:b='http://www.google.com/2005/gml/b' xmlns:data='http://www.google.com/2005/gml/data' xmlns:expr='http://www.google.com/2005/gml/expr'>
<head>
  <meta content='width=device-width, initial-scale=1.0' name='viewport'/>
  <b:include data='blog' name='all-head-content'/>
  <title><data:blog.pageTitle/></title>
  <b:if cond='data:blog.metaDescription'>
    <meta expr:content='data:blog.metaDescription' name='description'/>
  </b:if>
  <link expr:href='data:blog.canonicalUrl' rel='canonical'/>
  <meta expr:content='data:blog.pageTitle' property='og:title'/>
  <meta expr:content='data:blog.metaDescription' property='og:description'/>
  <meta content='website' property='og:type'/>
  <meta expr:content='data:blog.canonicalUrl' property='og:url'/>
  <meta content='summary_large_image' name='twitter:card'/>
  <meta expr:content='data:blog.pageTitle' name='twitter:title'/>
  <meta expr:content='data:blog.metaDescription' name='twitter:description'/>
  <link href='https://fonts.googleapis.com' rel='preconnect'/>
  <link crossorigin='anonymous' href='https://fonts.gstatic.com' rel='preconnect'/>
  <link href='https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700&amp;display=swap' media='print' onload="this.media='all'" rel='stylesheet'/>
  <noscript><link href='https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700&amp;display=swap' rel='stylesheet'/></noscript>
  <script defer='defer' src='https://cdn.example.com/site.js'></script>
  <b:skin><![CDATA[
body{margin:0;font-family:"Plus Jakarta Sans",sans-serif;color:#0f172a;background:#fff}main{max-width:720px;margin:0 auto;padding:24px}
]]></b:skin>
</head>
<body>
  <header>
    <b:section id='header'>
      <b:widget id='Header1' locked='true' title='Site Title' type='Header'>
        <b:includable id='main'>
          <h1><a expr:href='data:blog.homepageUrl'><data:title/></a></h1>
        </b:includable>
      </b:widget>
    </b:section>
  </header>
  <main>
    <b:section id='main-posts'>
      <b:widget id='Blog1' locked='true' title='Posts' type='Blog'>
        <b:includable id='main'>
          <b:loop values='data:posts' var='post'>
            <article>
              <img decoding='async' expr:alt='data:post.title' expr:src='data:post.firstImageUrl' fetchpriority='high' height='450' loading='eager' width='800'/>
              <h2><a expr:href='data:post.url'><data:post.title/></a></h2>
              <p><a href='https://example.com/docs' rel='noopener noreferrer' target='_blank'>Read documentation</a></p>
            </article>
          </b:loop>
        </b:includable>
      </b:widget>
    </b:section>
  </main>
</body>
</html>`,
  },
  {
    id: 'sax-crash-repro',
    name: 'SAXParseException Repro',
    description: 'Minimal reproduction of common Blogger upload rejections: unescaped &, unclosed <br>, nested <a>, and duplicate widget IDs.',
    xml: `<?xml version="1.0" encoding="UTF-8" ?>
<html xmlns:b='http://www.google.com/2005/gml/b' xmlns:data='http://www.google.com/2005/gml/data' xmlns:expr='http://www.google.com/2005/gml/expr'>
<head>
  <title><data:blog.pageTitle/></title>
  <meta name='theme-color' content='#0f172a'>
  <b:skin><![CDATA[
    body { padding: 16px; }
  ]]></b:skin>
</head>
<body>
  <b:section id='content'>
    <b:widget id='Blog1' type='Blog'>
      <b:includable id='main'>
        <h1>News & Updates</h1>
        <br>
        <p><a href='https://example.com/?a=1&b=2'>Outer <a href='/inner'>nested link</a></p>
      </b:includable>
    </b:widget>
    <b:widget id='Blog1' type='Blog'>
      <b:includable id='main'>
        <p>Duplicate widget block</p>
      </b:includable>
    </b:widget>
  </b:section>
</body>
</html>`,
  },
];
