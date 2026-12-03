-- 0013a_driver_dq_documents
-- Driver qualification file documents (owner's decision of 12/03/2026, PRODUCT_SPEC.md §4.7): besides application,
-- CDL, medical card, MVR and drug test, a driver's documents can be the PSP report, the Clearinghouse query, the road
-- test certificate and the previous employers' verification.

alter table public.documents drop constraint documents_type;
alter table public.documents add constraint documents_type check (
  (entity_type = 'driver' and doc_type in ('application', 'cdl', 'medical_card', 'mvr', 'psp', 'clearinghouse', 'drug_test',
                                           'road_test', 'employment_verification', 'other'))
  or (entity_type = 'truck' and doc_type in ('registration', 'insurance', 'annual_inspection', 'lease_title', 'permits', 'other'))
  or (entity_type = 'trailer' and doc_type in ('registration', 'annual_inspection', 'lease_title', 'other'))
  or (entity_type = 'work_order' and doc_type in ('invoice', 'estimate', 'photo', 'other'))
);
