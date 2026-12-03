from django.urls import path
from .views import *


urlpatterns = [
    path('admin/dashboard/', AdminDashboardView.as_view()),
    path('admin/courses/<int:pk>/', AdminCourseModerationView.as_view()),
    path('category/', CategoryListCreateAPIView.as_view()),
    path('category/<int:pk>/', CategoryRetrieveUpdateDestroyAPIView.as_view()),
    
    path('course/', CourseListCreateAPIView.as_view()),
    path('course/<int:pk>/', CourseRetrieveUpdateDestroyAPIView.as_view()),

    path('resourse/', ResourseListCreateAPIView.as_view()),
    path('resourse/<int:pk>/', ResourseRetrieveUpdateDestroyAPIView.as_view()),

    path('review/', ReviewListCreateAPIView.as_view()),
    path('review/<int:pk>/', ReviewRetrieveUpdateDestroy.as_view()),

    path('purchase/', PurchaseView.as_view()),
]
