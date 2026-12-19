import { TR_PART1 } from './tr/part1.js';
import { TR_PART2 } from './tr/part2.js';
import { TR_INTERFACES } from './tr/interfaces.js';
import { TR_INTELLIGENCE } from './tr/intelligence.js';
import { TR_PHASE11 } from './tr/phase11.js';

/**
 * Turkish message catalogue.
 *
 * The catalogue is keyed by the exact English source string used in the UI.
 * Keeping the English text as the key makes the translation easy to audit: if a
 * developer changes a label and forgets to update its translation, the English
 * text is shown instead of a raw key such as `nav.settings`.
 *
 * Only user-interface copy belongs here. Business records (campaign names,
 * employee names, task titles, notes) are never translated: they are stored in
 * whatever language the person who created them used.
 */
export const TR_MESSAGES = {
  ...TR_PART1,
  ...TR_PART2,
  ...TR_INTERFACES,
  ...TR_INTELLIGENCE,
  ...TR_PHASE11,
};

/**
 * Server-side validation messages are written in English by the resolver.
 * These keys let the Custom UI show the same message in Turkish without
 * changing the stored API contract or the audit log.
 */
export const TR_SERVER_MESSAGES = {
  'A required field is missing.': 'Zorunlu bir alan eksik.',
  'You do not have access to this workspace.': 'Bu çalışma alanına erişiminiz yok.',
  'You do not have permission to perform this action.':
    'Bu işlemi gerçekleştirme izniniz yok.',
  'The record was changed by someone else. Reload the workspace and try again.':
    'Kayıt başka biri tarafından değiştirildi. Çalışma alanını yeniden yükleyip tekrar deneyin.',
  'The workspace is read-only for your role.': 'Çalışma alanı rolünüz için salt okunur.',
  'That record no longer exists.': 'Bu kayıt artık mevcut değil.',
  'The request could not be completed.': 'İstek tamamlanamadı.',
  'The confirmation code is incorrect or has expired.':
    'Doğrulama kodu yanlış veya süresi dolmuş.',
  'The task was already created.': 'Görev zaten oluşturuldu.',
  'A Jira administrator must initialize BusinessHub first.': 'Önce bir Jira yöneticisi BusinessHub’ı başlatmalıdır.',
  'A campaign must clear Finance, HR and Operations before activation.': 'Kampanya etkinleştirilmeden önce Finans, İK ve Operasyonlar aşamalarından geçmelidir.',
  'A decided campaign cannot be deleted.': 'Karara bağlanan kampanya silinemez.',
  'A leave request cannot exceed one year.': 'İzin talebi bir yıldan uzun olamaz.',
  'A newer Jira status was already saved. Refresh Jira.': 'Daha yeni bir Jira durumu zaten kaydedildi. Jira’yı yenileyin.',
  'A project with that key already exists.': 'Bu anahtara sahip bir proje zaten var.',
  'A reporting relationship cannot form a cycle.': 'Yönetici atamaları döngü oluşturamaz.',
  'A request ID cannot be reused for a different action.': 'İstek kimliği farklı bir işlem için yeniden kullanılamaz.',
  'A requester cannot decide their own budget request.': 'Talep sahibi kendi bütçe talebi hakkında karar veremez.',
  'Add a task description before creating this Jira issue.': 'Bu Jira iş öğesini oluşturmadan önce görev açıklaması ekleyin.',
  'Administrator access required.': 'Yönetici erişimi gerekiyor.',
  'An earlier create request has no confirmed result. Use Find created issue.': 'Önceki oluşturma isteği doğrulanmadı. “Oluşturulan iş öğesini bul” seçeneğini kullanın.',
  'Another user changed the workspace. Review the latest records before retrying.': 'Başka bir kullanıcı çalışma alanını değiştirdi. Yeniden denemeden önce güncel kayıtları inceleyin.',
  'Ask a BusinessHub administrator to grant your Jira account access.': 'Jira hesabınıza erişim vermesi için bir BusinessHub yöneticisine başvurun.',
  'Assignee not found.': 'Atanacak kişi bulunamadı.',
  'BusinessHub could not complete that request. Try again from the BusinessHub AI page.': 'BusinessHub isteği tamamlayamadı. BusinessHub AI sayfasından tekrar deneyin.',
  'BusinessHub project not found.': 'BusinessHub projesi bulunamadı.',
  'BusinessHub is finishing setup on this site. Please try again in a few seconds.': 'BusinessHub bu sitede kurulumu tamamlıyor. Lütfen birkaç saniye sonra tekrar deneyin.',
  'BusinessHub storage is not ready or temporarily unavailable.': 'BusinessHub depolaması hazır değil veya geçici olarak kullanılamıyor.',
  'BusinessHub task not found.': 'BusinessHub görevi bulunamadı.',
  'Campaign spend must stay within its approved budget.': 'Kampanya harcaması onaylanan bütçeyi aşamaz.',
  'Check the supplied fields, dates and amounts.': 'Girilen alanları, tarihleri ve tutarları kontrol edin.',
  'Choose a BusinessHub project by key or name.': 'Anahtarını veya adını kullanarak bir BusinessHub projesi seçin.',
  'Choose a Jira priority.': 'Bir Jira önceliği seçin.',
  'Choose a Marketing employee as the campaign owner.': 'Kampanya sorumlusu olarak bir Pazarlama çalışanı seçin.',
  'Choose an active Marketing employee as the campaign owner.': 'Kampanya sorumlusu olarak aktif bir Pazarlama çalışanı seçin.',
  'The campaign end date must be today or later.': 'Kampanya bitiş tarihi bugün veya daha sonrası olmalıdır.',
  'Choose a creatable, non-subtask issue type for this Jira project.': 'Bu Jira projesinde oluşturulabilen bir ana iş öğesi türü seçin.',
  'Choose a due date today or later.': 'Bugün veya sonrasına bir son tarih seçin.',
  'Choose a priority available in this Jira project.': 'Bu Jira projesinde kullanılabilen bir öncelik seçin.',
  'Choose a valid period ending today or earlier.': 'Bugün veya daha önce biten geçerli bir dönem seçin.',
  'Choose a visible scenario record.': 'Görünür bir senaryo kaydı seçin.',
  'Choose an active Atlassian user visible in the Jira directory.': 'Jira dizininde görünür ve etkin bir Atlassian kullanıcısı seçin.',
  'Choose an active employee who is available on those dates.': 'Bu tarihlerde müsait olan aktif bir çalışan seçin.',
  'Choose an eligible Jira assignee.': 'Jira’da atanabilecek bir kullanıcı seçin.',
  'Choose an employee assigned to this workflow by HR.': 'İK’nın bu iş akışına atadığı bir çalışanı seçin.',
  'Choose custom period when supplying dates.': 'Tarih girerken özel dönem seçin.',
  'Confirm task creation in the BusinessHub AI page. Chat cannot authorize a write.': 'Görevi BusinessHub AI sayfasında doğrulayın. Sohbet yazma işlemlerini yetkilendiremez.',
  'Connect this BusinessHub project to Jira first.': 'Önce bu BusinessHub projesini Jira’ya bağlayın.',
  'Conversions cannot exceed the number of leads.': 'Dönüşüm sayısı potansiyel müşteri sayısını aşamaz.',
  'Creation was not confirmed. Use Find created issue.': 'Oluşturma doğrulanmadı. “Oluşturulan iş öğesini bul” seçeneğini kullanın.',
  'Delete or reassign linked deals before removing this customer.': 'Bu müşteriyi kaldırmadan önce bağlı anlaşmaları silin veya yeniden atayın.',
  'Enable Summary and Labels on this Jira issue type’s create screen.': 'Bu Jira iş öğesi türünün oluşturma ekranında Özet ve Etiketler alanlarını etkinleştirin.',
  'Enter a rejection reason.': 'Reddetme gerekçesini girin.',
  'Fictional data can only be loaded into an empty workspace.': 'Kurgusal veriler yalnızca boş bir çalışma alanına yüklenebilir.',
  'Finance approval and HR staffing are required before planning delivery.': 'Teslimat planlamasından önce Finans onayı ve İK ekip ataması gerekir.',
  'Finance must approve this budget before staffing.': 'Ekip atamasından önce Finans bu bütçeyi onaylamalıdır.',
  'Intelligence input is too large.': 'Analiz girdisi çok büyük.',
  'Intelligence is unavailable in role preview.': 'Rol önizlemesinde analiz kullanılamaz.',
  'Intelligence quota reached (30 requests/minute). Retry next minute.': 'Analiz kotası doldu (dakikada 30 istek). Bir sonraki dakika yeniden deneyin.',
  'Invalid AI assistant request. Check the supplied values.': 'Geçersiz AI asistanı isteği. Girilen değerleri kontrol edin.',
  'Invalid Jira correlation marker.': 'Jira eşleştirme işareti geçersiz.',
  'Invalid Jira integration request.': 'Geçersiz Jira entegrasyon isteği.',
  'Invalid audit cursor.': 'Geçersiz denetim sayfası imleci.',
  'Invalid intelligence parameters.': 'Analiz parametreleri geçersiz.',
  'Invalid request envelope.': 'İstek biçimi geçersiz.',
  'Invalid role console request.': 'Geçersiz rol konsolu isteği.',
  'Jira did not confirm creation. Use Find created issue; sending another create could duplicate it.': 'Jira oluşturmayı doğrulamadı. “Oluşturulan iş öğesini bul” seçeneğini kullanın. Yeni istek yinelenen kayıt oluşturabilir.',
  'Jira did not provide a supported status category and update time.': 'Jira desteklenen bir durum kategorisi ve güncelleme zamanı vermedi.',
  'Jira did not return the linked issue in its connected project.': 'Jira, bağlı iş öğesini ilgili projede döndürmedi.',
  'Jira directory access failed. Check Browse users permission and try again.': 'Jira dizinine erişilemedi. Kullanıcılara göz atma iznini kontrol edip tekrar deneyin.',
  'Jira has not returned the new status yet. Use Sync status from Jira.': 'Jira yeni durumu henüz döndürmedi. “Durumu Jira’dan eşitle” seçeneğini kullanın.',
  'Jira returned a different project.': 'Jira farklı bir proje döndürdü.',
  'Jira returned an invalid metadata page.': 'Jira geçersiz bir üst veri sayfası döndürdü.',
  'Jira returned an invalid user list.': 'Jira geçersiz bir kullanıcı listesi döndürdü.',
  'Jira returned an unexpected assignee list.': 'Jira beklenmeyen bir atanabilir kullanıcı listesi döndürdü.',
  'Jira returned an unexpected page.': 'Jira beklenmeyen bir sayfa döndürdü.',
  'Jira returned an unexpected result.': 'Jira beklenmeyen bir sonuç döndürdü.',
  'Jira returned conflicting status data. Refresh Jira.': 'Jira çelişkili durum bilgisi döndürdü. Jira’yı yenileyin.',
  'Jira returned unexpected transitions.': 'Jira beklenmeyen geçişler döndürdü.',
  'More than one Jira issue may match. No link was changed.': 'Birden fazla Jira iş öğesi eşleşiyor olabilir. Bağlantı değiştirilmedi.',
  'Narrow the report: evidence exceeds the response budget.': 'Raporu daraltın. Kanıtlar yanıt boyutu sınırını aşıyor.',
  'No Jira issue is linked.': 'Bağlı Jira iş öğesi yok.',
  'No visible match yet. Jira search can lag or the issue may be restricted. No create was resent.': 'Henüz görünür eşleşme yok. Jira araması gecikebilir veya iş öğesi kısıtlanmış olabilir. Oluşturma isteği tekrar gönderilmedi.',
  'Notification not found.': 'Bildirim bulunamadı.',
  'Only Operations managers and BusinessHub administrators can create delivery tasks.': 'Yalnızca operasyon yöneticileri ve BusinessHub yöneticileri teslimat görevi oluşturabilir.',
  'Only Operations managers and BusinessHub administrators can use Jira integration.': 'Yalnızca operasyon yöneticileri ve BusinessHub yöneticileri Jira entegrasyonunu kullanabilir.',
  'Only a Jira administrator can initialize BusinessHub.': 'BusinessHub’ı yalnızca bir Jira yöneticisi başlatabilir.',
  'Only an administrator can update organization settings.': 'Organizasyon ayarlarını yalnızca bir yönetici güncelleyebilir.',
  'Only pending budgets can be edited. Finance decisions are final.': 'Yalnızca bekleyen bütçeler düzenlenebilir. Finans kararları kesindir.',
  'Only role or department assignments can be saved here.': 'Burada yalnızca rol veya departman atamaları kaydedilebilir.',
  'Project not found.': 'Proje bulunamadı.',
  'Projects with linked or pending Jira issues cannot be deleted.': 'Bağlı veya bekleyen Jira iş öğelerine sahip projeler silinemez.',
  'Projects with linked workflows or finance records cannot be deleted.': 'Bağlı iş akışı veya finans kaydı olan projeler silinemez.',
  'Provide either a project ID or a project name, not both.': 'Proje kimliği veya adı bilgilerinden yalnızca birini girin.',
  'Provide either an assignee ID or an assignee name, not both.': 'Atanan kişinin kimliği veya adı bilgilerinden yalnızca birini girin.',
  'Reassign owned records and pending delivery plans before removing this employee.': 'Çalışanı kaldırmadan önce sorumlu olduğu kayıtları ve bekleyen teslimat planlarını yeniden atayın.',
  'Remove the linked applications before deleting this vacancy.': 'Pozisyonu silmeden önce bağlı başvuruları kaldırın.',
  'Reports are limited to 367 inclusive days.': 'Raporlar başlangıç ve bitiş dahil en fazla 367 günü kapsayabilir.',
  'Scenario amount is outside supported bounds.': 'Senaryo tutarı desteklenen sınırların dışında.',
  'Sign in to Jira with a licensed account.': 'Jira’da lisanslı bir hesapla oturum açın.',
  'That confirmation belongs to a different account.': 'Bu doğrulama başka bir hesaba ait.',
  'That confirmation has expired. Ask for a new proposal.': 'Bu doğrulamanın süresi doldu. Yeni bir öneri isteyin.',
  'That confirmation is for a different action.': 'Bu doğrulama farklı bir işleme ait.',
  'That confirmation is not valid. Ask for a new proposal.': 'Bu doğrulama geçersiz. Yeni bir öneri isteyin.',
  'That record is no longer available.': 'Bu kayıt artık kullanılamıyor.',
  'That transition is no longer available. Refresh Jira.': 'Bu geçiş artık kullanılamıyor. Jira’yı yenileyin.',
  'The Jira creation intent changed.': 'Jira oluşturma isteği değişti.',
  'The Jira project connection changed.': 'Jira proje bağlantısı değişti.',
  'The confirmation code does not match this proposal.': 'Doğrulama kodu bu öneriyle eşleşmiyor.',
  'The department does not have enough uncommitted budget.': 'Departmanın serbest bütçesi yeterli değil.',
  'The end date must not precede the start date.': 'Bitiş tarihi başlangıç tarihinden önce olamaz.',
  'The expense and project must use the same department.': 'Masraf ve proje aynı departmana ait olmalıdır.',
  'The issue changed in Jira. Refresh before choosing a transition.': 'Jira iş öğesi değişti. Geçiş seçmeden önce yenileyin.',
  'The last administrator cannot be removed.': 'Son yönetici kaldırılamaz.',
  'The linked project does not have enough remaining budget.': 'Bağlı projenin kalan bütçesi yeterli değil.',
  'The matching issue could not be verified. Nothing was linked.': 'Eşleşen iş öğesi doğrulanamadı; bağlantı kurulmadı.',
  'The project budget cannot be below spend to date.': 'Proje bütçesi bugüne kadarki harcamadan az olamaz.',
  'The request does not match the campaign budget.': 'Talep kampanya bütçesiyle eşleşmiyor.',
  'The request is too large.': 'İstek çok büyük.',
  'The selected vacancy is not accepting applications.': 'Seçilen pozisyon başvuru kabul etmiyor.',
  'The task is linked to another Jira issue.': 'Görev başka bir Jira iş öğesine bağlı.',
  'The task or Jira project changed. Reload the form.': 'Görev veya Jira projesi değişti. Formu yeniden yükleyin.',
  'The task was created but could not be read back. Refresh the workspace.': 'Görev oluşturuldu ancak tekrar okunamadı. Çalışma alanını yenileyin.',
  'The workspace changed. Review the latest records before retrying.': 'Çalışma alanı değişti. Yeniden denemeden önce güncel kayıtları inceleyin.',
  'The workspace is busy. Refresh before retrying.': 'Çalışma alanı meşgul. Yeniden denemeden önce yenileyin.',
  'The workspace membership limit has been reached.': 'Çalışma alanının üyelik sınırına ulaşıldı.',
  'There is no pending Jira creation to recover.': 'Kurtarılacak bekleyen Jira oluşturma isteği yok.',
  'This Jira issue is already linked to another task.': 'Bu Jira iş öğesi zaten başka bir göreve bağlı.',
  'This account is not a workspace member.': 'Bu hesap çalışma alanı üyesi değil.',
  'This candidate already applied.': 'Bu aday zaten başvurdu.',
  'This employee email is already in use.': 'Bu çalışan e-posta adresi zaten kullanılıyor.',
  'This issue type has too many create fields. Select a simpler issue type.': 'Bu iş öğesi türünün çok fazla oluşturma alanı var. Daha basit bir tür seçin.',
  'This leave request was already decided.': 'Bu izin talebi zaten karara bağlandı.',
  'This project cannot be reconnected while it has linked or pending Jira issues.': 'Bağlı veya bekleyen Jira iş öğeleri varken bu proje yeniden bağlanamaz.',
  'This reference is already in use.': 'Bu referans zaten kullanılıyor.',
  'This request is not at the Finance gate.': 'Bu talep Finans onayı aşamasında değil.',
  'This request overlaps an approved leave request.': 'Bu talep onaylanmış bir izinle çakışıyor.',
  'This request was already decided.': 'Bu talep zaten karara bağlandı.',
  'This task already has a link or a pending request.': 'Bu görevin zaten bir bağlantısı veya bekleyen isteği var.',
  'This task already has a linked issue or a creation in progress.': 'Bu göreve zaten bir iş öğesi bağlı veya oluşturma işlemi sürüyor.',
  'This transaction was already posted.': 'Bu işlem zaten deftere işlendi.',
  'This vacancy is not accepting applications.': 'Bu pozisyon başvuru kabul etmiyor.',
  'This workspace has reached its storage limit. Contact your BusinessHub administrator.': 'Çalışma alanı depolama sınırına ulaştı. BusinessHub yöneticinize başvurun.',
  'This workspace has reached its storage limit. Remove records before adding more.': 'Çalışma alanı depolama sınırına ulaştı. Yeni kayıt eklemeden önce eski kayıtları kaldırın.',
  'Unknown assistant action.': 'Bilinmeyen asistan eylemi.',
  'Unknown preview role.': 'Bilinmeyen önizleme rolü.',
  'Unknown role.': 'Bilinmeyen rol.',
  'Unknown workspace operation.': 'Bilinmeyen çalışma alanı işlemi.',
  'Use 0–365 extension days.': 'Uzatma için 0–365 gün girin.',
  'Use 1–40 assumed people.': 'Varsayılan kişi sayısı olarak 1–40 girin.',
  'Use the Jira controls to change the status of a linked or pending task.': 'Bağlı veya bekleyen görevlerin durumunu Jira denetimleriyle değiştirin.',
  'Workflow campaign dates cannot change after a budget decision.': 'Bütçe kararı verildikten sonra iş akışındaki kampanya tarihleri değiştirilemez.',
  'Workflow-linked project funding, department and completion are controlled by the workflow.': 'Bağlı projenin finansmanı, departmanı ve tamamlanma durumu iş akışı tarafından yönetilir.',
  'You cannot change your own role.': 'Kendi rolünüzü değiştiremezsiniz.',
  'You lack the required Jira permissions in this project.': 'Bu projede gerekli Jira izinleriniz yok.',
  'Your BusinessHub role does not permit this action.': 'BusinessHub rolünüz bu işleme izin vermiyor.',
  'Your role cannot run this scenario.': 'Rolünüz bu senaryoyu çalıştıramaz.',
};

// The resolver and UI Kit use an explicit language instead of browser state.
export function translateMessage(locale, source, params) {
  const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  let message = source;
  if (locale === 'tr') {
    if (has(TR_MESSAGES, source)) message = TR_MESSAGES[source];
    else if (has(TR_SERVER_MESSAGES, source)) message = TR_SERVER_MESSAGES[source];
  }
  return params ? message.replace(/\{(\w+)\}/g, (token, key) =>
    has(params, key) ? String(params[key]) : token,
  ) : message;
}
