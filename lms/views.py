from rest_framework import generics
from .serializers import CategorySerialzier, CourseSerialzier, ResourseSerialzier, ReviewSerialzier
from rest_framework.permissions import IsAuthenticated


class CategoryListCreateAPIView(generics.ListCreateAPIView):
    serializer_class = CategorySerialzier
    permission_classes = [IsAuthenticated]


class CategoryRetrieveUpdateDestroyAPIView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = CategorySerialzier
    permission_classes = [IsAuthenticated]


class CourseListCreateAPIView(generics.ListCreateAPIView):
    serializer_class = CourseSerialzier
    permission_classes = [IsAuthenticated]


class CourseRetrieveUpdateDestroyAPIView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = CourseSerialzier
    permission_classes = [IsAuthenticated]


class ResourseListCreateAPIView(generics.ListCreateAPIView):
    serializer_class = ResourseSerialzier
    permission_classes = [IsAuthenticated]


class ResourseRetrieveUpdateDestroyAPIView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = ResourseSerialzier
    permission_classes = [IsAuthenticated]


class ReviewListCreateAPIView(generics.ListCreateAPIView):
    serializer_class = ReviewSerialzier
    permission_classes = [IsAuthenticated]


class ReviewRetrieveUpdateDestroy(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = ReviewSerialzier
    permission_classes = [IsAuthenticated]

