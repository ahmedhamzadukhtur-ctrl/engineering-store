const cfg = window.STORE_CONFIG || {};
const state = { categories: [], products: [], cart: JSON.parse(localStorage.getItem("nawa-cart") || "[]") };
const $ = (id) => document.getElementById(id);
const icons = ["⌘","◈","⌁","⌬","ϟ","⚙","⌁","▦"];
const categoryNames = ["Arduino","ESP32","Sensors","Electronic Components","Power","Robotics","Communication","Engineering Projects"];
const categoryArabic = {"Arduino":"أردوينو","ESP32":"وحدات ESP32","Sensors":"الحساسات","Electronic Components":"المكوّنات الإلكترونية","Power":"الطاقة والتغذية","Robotics":"الروبوتات","Communication":"الاتصالات","Engineering Projects":"المشاريع الهندسية"};
function escapeHTML(value){return String(value ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
async function api(path, options={}) {
  if(!cfg.SUPABASE_URL || !cfg.SUPABASE_PUBLISHABLE_KEY) throw new Error("Supabase configuration is missing");
  const response = await fetch(cfg.SUPABASE_URL + "/rest/v1/" + path, { ...options, headers: { apikey: cfg.SUPABASE_PUBLISHABLE_KEY, Authorization: "Bearer " + cfg.SUPABASE_PUBLISHABLE_KEY, ...(options.headers || {}) } });
  if(!response.ok) throw new Error("Supabase request failed: " + response.status);
  return response.status === 204 ? null : response.json();
}
function showToast(message){const el=$("toast");el.textContent=message;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2300);}
function formatPrice(value){const n=Number(value);return Number.isFinite(n)&&n>0?n.toLocaleString("en-US")+" د.ع":"يُحدّد السعر لاحقاً";}
function getField(item, keys, fallback=""){for(const key of keys){if(item[key]!==undefined&&item[key]!==null&&item[key]!=="")return item[key];}return fallback;}
function isVisibleProduct(p){const status=String(getField(p,["status","publication_status"],"")).toLowerCase();const hidden=p.is_published===false||p.is_active===false||p.published===false||["draft","hidden","archived"].includes(status);return !hidden;}
async function loadCategories(){
  const grid=$("categoryGrid");
  try{
    const rows=await api("categories?select=*&order=created_at.asc");
    state.categories=Array.isArray(rows)?rows:[];
    const byName=new Map(state.categories.map(c=>[String(getField(c,["slug","name","title"],"")).toLowerCase(),c]));
    const ordered=categoryNames.map(n=>byName.get(n.toLowerCase())||state.categories.find(c=>String(getField(c,["name","title"],"")).toLowerCase()===n.toLowerCase())).filter(Boolean);
    const items=ordered.length?ordered:state.categories;
    grid.innerHTML=items.length?items.map((c,i)=>{const name=getField(c,["name_ar","title_ar","name","title"],"قسم إلكتروني");const desc=getField(c,["description_ar","description"],"اكتشف المكوّنات والقطع المتخصصة");return '<a class="category-card" href="#products" data-category="'+escapeHTML(c.id)+'"><span class="category-icon">'+icons[i%icons.length]+'</span><h3>'+escapeHTML(name)+'</h3><p>'+escapeHTML(desc)+'</p><span class="category-arrow">↙</span></a>';}).join(""):'<div class="loading-card">ستظهر الأقسام بعد تفعيلها في قاعدة البيانات.</div>';
    const select=$("categoryFilter");select.innerHTML='<option value="">كل الأقسام</option>'+items.map(c=>'<option value="'+escapeHTML(c.id)+'">'+escapeHTML(getField(c,["name_ar","title_ar","name","title"],"قسم"))+'</option>').join("");
    grid.querySelectorAll("[data-category]").forEach(el=>el.addEventListener("click",()=>{select.value=el.dataset.category;renderProducts();}));
  }catch(error){grid.innerHTML='<div class="loading-card">تعذّر تحميل الأقسام. تأكد من إعدادات قاعدة البيانات وسياسات القراءة العامة.</div>';console.error(error);}
}
async function loadProducts(){
  try{
    const rows=await api("products?select=*&order=created_at.desc");
    state.products=(Array.isArray(rows)?rows:[]).filter(isVisibleProduct);
    renderProducts();
  }catch(error){$("productGrid").innerHTML='<div class="loading-card">تعذّر الاتصال بالمنتجات. راجع صلاحيات القراءة (RLS) في Supabase.</div>';console.error(error);}
}
function renderProducts(){
  const query=$("searchInput").value.trim().toLowerCase(),category=$("categoryFilter").value;
  const rows=state.products.filter(p=>{
    const title=String(getField(p,["name_ar","title_ar","name","title","product_name"],"")).toLowerCase();
    const model=String(getField(p,["model_number","sku","brand"],"")).toLowerCase();
    const matches=(title+" "+model).includes(query);
    const cat=String(getField(p,["category_id","category"],""));
    return matches&&(!category||cat===category);
  });
  $("productGrid").innerHTML=rows.map(p=>{
    const id=getField(p,["id"],"");const title=getField(p,["name_ar","title_ar","name","title","product_name"],"منتج إلكتروني");const desc=getField(p,["description_ar","description"],"مكوّن إلكتروني للمشاريع الهندسية.");const price=getField(p,["sale_price","price"],0);const image=getField(p,["image_url","main_image","thumbnail_url"],"");const cat=state.categories.find(c=>String(c.id)===String(p.category_id));const catName=cat?getField(cat,["name_ar","name","title"],"إلكترونيات"):"إلكترونيات";
    return '<article class="product-card"><div class="product-image">'+(image?'<img src="'+escapeHTML(image)+'" alt="'+escapeHTML(title)+'" loading="lazy">':'⌘')+'</div><div class="product-info"><small>'+escapeHTML(catName)+'</small><h3>'+escapeHTML(title)+'</h3><p>'+escapeHTML(desc)+'</p><div class="product-bottom"><span class="product-price">'+formatPrice(price)+'</span><button class="add-button" data-add="'+escapeHTML(id)+'" '+(!id?'disabled':'')+'>أضف للسلة +</button></div></div></article>';
  }).join("");
  $("productEmpty").hidden=rows.length>0;
  $("productGrid").querySelectorAll("[data-add]").forEach(btn=>btn.addEventListener("click",()=>addToCart(btn.dataset.add)));
}
function addToCart(id){const p=state.products.find(x=>String(x.id)===String(id));if(!p)return;const item=state.cart.find(x=>String(x.id)===String(id));if(item)item.quantity++;else state.cart.push({id:p.id,name:getField(p,["name_ar","title_ar","name","title"],"منتج"),price:Number(getField(p,["sale_price","price"],0))||0,quantity:1});saveCart();showToast("تمت إضافة المنتج إلى السلة");}
function saveCart(){localStorage.setItem("nawa-cart",JSON.stringify(state.cart));$("cartCount").textContent=state.cart.reduce((a,b)=>a+b.quantity,0);if($("mobileCartCount"))$("mobileCartCount").textContent=state.cart.reduce((a,b)=>a+b.quantity,0);renderCart();}
function renderCart(){$("cartItems").innerHTML=state.cart.length?state.cart.map((x,i)=>'<div class="cart-row"><span>'+escapeHTML(x.name)+' × '+x.quantity+'</span><span>'+formatPrice(x.price*x.quantity)+' <button data-remove="'+i+'">حذف</button></span></div>').join(""):'<p class="empty-note">سلتك فارغة حالياً.</p>';$("cartTotal").textContent=formatPrice(state.cart.reduce((a,b)=>a+b.price*b.quantity,0));$("cartItems").querySelectorAll("[data-remove]").forEach(b=>b.addEventListener("click",()=>{state.cart.splice(Number(b.dataset.remove),1);saveCart();}));}
function openCart(open){$("cartOverlay").classList.toggle("open",open);}
$("cartOpen").addEventListener("click",()=>openCart(true));if($("mobileCartOpen"))$("mobileCartOpen").addEventListener("click",()=>openCart(true));$("cartClose").addEventListener("click",()=>openCart(false));$("cartOverlay").addEventListener("click",e=>{if(e.target===$("cartOverlay"))openCart(false);});
$("searchInput").addEventListener("input",renderProducts);$("categoryFilter").addEventListener("change",renderProducts);
$("themeToggle").addEventListener("click",()=>{document.body.classList.toggle("light");localStorage.setItem("nawa-theme",document.body.classList.contains("light")?"light":"dark");});
if(localStorage.getItem("nawa-theme")==="light")document.body.classList.add("light");
$("checkoutButton").addEventListener("click",()=>showToast(state.cart.length?"مرحلة تأكيد الطلب ستُفعّل بعد تجهيز خدمة الطلبات الآمنة.":"السلة فارغة"));
$("year").textContent=new Date().getFullYear();saveCart();loadCategories();loadProducts();