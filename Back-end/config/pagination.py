from rest_framework.pagination import PageNumberPagination


class StandardPagination(PageNumberPagination):
    page_size = 10                        # لو الفرونت ما طلبش حجم، ده الافتراضي
    page_size_query_param = 'page_size'   # الاسم اللي بيكتبه الفرونت: ?page_size=100
    max_page_size = 500                   # حد أقصى حتى لو طلب أكتر


    